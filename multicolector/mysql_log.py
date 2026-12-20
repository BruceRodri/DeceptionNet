"""LEER EL GENERAL LOG DEL MYSQL FICTICIO SIN PUBLICAR CREDENCIALES."""
import hashlib
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path

import redis
from adaptadores import origen_simulado

FUENTE = Path('/registros/mysql.log')
ESTADO = Path('/estado/checkpoint.json')
REDIS = redis.Redis(host='redis', port=6379, decode_responses=True, socket_connect_timeout=5)
PUBLICAR = REDIS.register_script('''
local existente = redis.call('HGET', KEYS[2], ARGV[1])
if existente then return existente end
local id = redis.call('XADD', KEYS[1], '*', unpack(ARGV, 2))
redis.call('HSET', KEYS[2], ARGV[1], id)
return id
''')

def publicar_linea(linea, posicion, conexiones):
    partes = linea.rstrip('\r\n').split('\t', 3)
    if len(partes) == 3:
        cuando, hilo_accion, argumento = partes
    elif len(partes) == 4:
        cuando, _, hilo_accion, argumento = partes
    else:
        return
    coincidencia = re.match(r'\s*(\d+)\s+(Connect|Query)\s*$', hilo_accion)
    if not coincidencia:
        return
    hilo, accion = coincidencia.groups()
    try:
        fecha = datetime.strptime(cuando.strip(), '%y%m%d %H:%M:%S').replace(tzinfo=timezone.utc)
    except ValueError:
        # EN EL GENERAL LOG DE MARIADB, LAS LINEAS Query NO REPITEN LA HORA.
        fecha = datetime.now(timezone.utc)
    usuario, origen = conexiones.get(hilo, ('', ''))
    if accion == 'Connect':
        denegado = re.search(r"Access denied for user '([^']+)'@'([^']+)'", argumento, re.I)
        conectado = re.search(r'([^\s@]+)@([^\s]+)', argumento)
        if denegado:
            tipo, usuario, origen = 'mysql.auth.failed', denegado.group(1), denegado.group(2)
        else:
            tipo = 'mysql.connection'
            if conectado:
                usuario, origen = conectado.group(1), conectado.group(2)
            if usuario.lower() == 'root' and origen.lower() in ('localhost', '127.0.0.1', '::1'):
                return
            conexiones[hilo] = (usuario, origen)
        consulta = ''
    elif accion == 'Query':
        # NO PUBLICAR SENTENCIAS QUE PUEDAN CONTENER PASSWORDS O SECRETOS.
        if re.search(r'\b(?:IDENTIFIED\s+BY|SET\s+PASSWORD|CREATE\s+USER|ALTER\s+USER)\b', argumento, re.I):
            return
        tipo, consulta = 'mysql.query', argumento[:1000]
    else:
        return
    identidad = hashlib.sha256(f'mysql:{posicion}:{linea}'.encode()).hexdigest()
    simulado = origen_simulado(origen)
    datos = {'tenant_id':'lab','sensor':'canary-bd','raw_event_id':identidad,
             'eventid':tipo,'timestamp':fecha.isoformat(),'src_ip':origen,
             'username':usuario,'input':consulta,'session':hilo,
             'simulado':'true' if simulado else 'false'}
    args = [identidad]
    for k, v in datos.items():
        args.extend((k, v))
    PUBLICAR(keys=['dn:eventos','dn:fuentes:ids'], args=args)

def main():
    try:
        estado = json.loads(ESTADO.read_text(encoding='utf-8'))
        identidad, posicion = estado['identidad'], int(estado['posicion'])
        conexiones = estado.get('conexiones', {})
    except (FileNotFoundError, ValueError, KeyError, TypeError):
        identidad = None
        posicion = FUENTE.stat().st_size if FUENTE.exists() else 0
        conexiones = {}
    print('COLECTOR MYSQL INICIADO', flush=True)
    while True:
        try:
            if FUENTE.exists():
                stat = FUENTE.stat()
                actual = f'{stat.st_dev}:{stat.st_ino}'
                if actual != identidad or stat.st_size < posicion:
                    identidad, posicion = actual, 0
                with FUENTE.open('rb') as archivo:
                    archivo.seek(posicion)
                    while True:
                        inicio = archivo.tell()
                        linea = archivo.readline()
                        if not linea or not linea.endswith(b'\n'):
                            break
                        publicar_linea(linea.decode('utf-8', 'replace'), f'{identidad}:{inicio}', conexiones)
                        posicion = archivo.tell()
                        temporal = ESTADO.with_suffix('.tmp')
                        temporal.write_text(json.dumps({'identidad':identidad,'posicion':posicion,'conexiones':conexiones}), encoding='utf-8')
                        os.replace(temporal, ESTADO)
        except (OSError, redis.RedisError) as error:
            print(f'COLECTOR MYSQL: {type(error).__name__}', flush=True)
        time.sleep(2)

if __name__ == '__main__':
    main()
