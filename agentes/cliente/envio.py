"""Enviar registros del señuelo HTTP mediante TLS con una cola SQLite durable.
No genera tráfico de prueba ni admite elegir la empresa en el mensaje.
"""
import argparse
import json
import os
import sqlite3
import ssl
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit


class Emisor:
    def __init__(self, url, token_file, ca, registros, estado):
        parsed = urlsplit(url)
        if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path not in ('','/'):
            raise ValueError('URL_HTTPS_INVALIDA')
        self.url = url.rstrip('/')
        self.token = Path(token_file).read_text(encoding='ascii').strip()
        self.context = ssl.create_default_context(cafile=str(ca))
        self.context.minimum_version = ssl.TLSVersion.TLSv1_2
        self.registros = Path(registros).resolve()
        self.db = sqlite3.connect(estado)
        self.db.execute('CREATE TABLE IF NOT EXISTS pendientes(id TEXT PRIMARY KEY,payload TEXT NOT NULL)')
        self.db.execute('CREATE TABLE IF NOT EXISTS metadatos(clave TEXT PRIMARY KEY,valor TEXT NOT NULL)')
        self.db.commit()

    def request(self, path, body=None):
        req = urllib.request.Request(self.url+path, data=None if body is None else json.dumps(body).encode(),
            headers={'Authorization':'Bearer '+self.token,'Content-Type':'application/json'})
        with urllib.request.urlopen(req,context=self.context,timeout=10) as response:
            return json.load(response)

    def meta(self, key):
        row = self.db.execute('SELECT valor FROM metadatos WHERE clave=?',(key,)).fetchone()
        return row[0] if row else None

    def setmeta(self, key, value):
        self.db.execute('INSERT INTO metadatos(clave,valor) VALUES (?,?) ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor',(key,str(value)))

    def ciclo(self):
        identity = self.request('/v2/identidad')
        if os.getenv('EXPECTED_AGENT_ID') and str(identity['agente_id']) != os.environ['EXPECTED_AGENT_ID']:
            raise ValueError('CREDENCIAL_DE_OTRO_AGENTE')
        if os.getenv('EXPECTED_TENANT_ID') and identity['tenant_id'] != os.environ['EXPECTED_TENANT_ID']:
            raise ValueError('CREDENCIAL_DE_OTRA_EMPRESA')
        self.identity=identity
        owner = json.dumps([identity['tenant_id'],identity['agente_id']])
        if self.meta('propietario') not in (None,owner):
            raise ValueError('COLA_PERTENECE_A_OTRO_AGENTE')
        if self.meta('archivo') not in (None,str(self.registros)):
            raise ValueError('COLA_PERTENECE_A_OTRO_ARCHIVO')
        with self.db:
            self.setmeta('propietario',owner)
            self.setmeta('archivo',self.registros)
        if self.registros.exists():
            offset = int(self.meta('offset') or 0)
            with self.registros.open('rb') as source:
                stat = os.fstat(source.fileno())
                file_id = f'{stat.st_dev}:{stat.st_ino}'
                if self.meta('identidad_archivo') not in (None,file_id):
                    raise ValueError('REGISTRO_REEMPLAZADO_REQUIERE_REVISION')
                with self.db:self.setmeta('identidad_archivo',file_id)
                if stat.st_size < offset:
                    raise ValueError('REGISTRO_REDUCIDO_REQUIERE_REVISION')
                source.seek(offset)
                while True:
                    line = source.readline()
                    if not line or not line.endswith(b'\n'):
                        break
                    item = json.loads(line)
                    if not isinstance(item,dict) or set(item)!={'id','timestamp','ip_origen'}:
                        raise ValueError('REGISTRO_INVALIDO')
                    with self.db:
                        self.db.execute('INSERT OR IGNORE INTO pendientes(id,payload) VALUES (?,?)',(item['id'],json.dumps(item)))
                        self.setmeta('offset',source.tell())
        count = 0
        while True:
            rows = self.db.execute('SELECT id,payload FROM pendientes ORDER BY rowid LIMIT 20').fetchall()
            if not rows:
                return count
            response = self.request('/v2/eventos',{'eventos':[json.loads(r[1]) for r in rows]})
            if not isinstance(response.get('aceptados'),list) or set(response['aceptados'])!={r[0] for r in rows}:
                raise ValueError('CONFIRMACION_INVALIDA')
            with self.db:
                self.db.executemany('DELETE FROM pendientes WHERE id=?',[(r[0],) for r in rows])
            count += len(rows)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='https://ingreso-agentes:8443')
    parser.add_argument('--token-file',default='/run/secrets/agent_token')
    parser.add_argument('--ca',default='/run/secrets/agente_tls.crt')
    parser.add_argument('--registros',default='/registros/eventos.jsonl')
    parser.add_argument('--estado',default='/estado/envio.db')
    parser.add_argument('--once',action='store_true')
    args=parser.parse_args()
    emitter=Emisor(args.url,args.token_file,args.ca,args.registros,args.estado)
    mtd=None
    try:
        while True:
            try:
                count=emitter.ciclo()
                if os.getenv('MTD_ENABLED')=='1':
                    if mtd is None:
                        from mtd_remoto import MtdRemoto
                        mtd=MtdRemoto(emitter,int(os.environ['WEB_PORT_BASE']))
                    mtd.process(emitter.identity)
                emitter.request('/v2/estado',{'estado':'operativo' if emitter.registros.exists() else 'error','detalle':'listo' if emitter.registros.exists() else 'fuente_ausente'})
                if count: print(f'Eventos confirmados: {count}',flush=True)
                if args.once:return
            except (OSError,ValueError,sqlite3.Error,KeyError,TypeError) as error:
                detail='archivo_modificado' if str(error).startswith(('REGISTRO_REDUCIDO','REGISTRO_REEMPLAZADO')) else 'datos_invalidos' if isinstance(error,(ValueError,KeyError,TypeError)) else 'envio_pendiente'
                try:
                    if not str(error).startswith('CREDENCIAL_DE_'):emitter.request('/v2/estado',{'estado':'error','detalle':detail})
                except (OSError,ValueError):pass
                print('Envío pendiente. Revisar conexión, credencial y registros. Tipo: '+type(error).__name__,flush=True)
                if args.once:raise SystemExit(1)
            time.sleep(3)
    finally:
        if mtd:mtd.gateway.listener.close()
        emitter.db.close()

if __name__=='__main__':main()
