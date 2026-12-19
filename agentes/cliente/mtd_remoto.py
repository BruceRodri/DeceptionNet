"""MTD de empresa: destino fijo, órdenes firmadas y resultados persistentes."""
import hashlib
import hmac
import json
import socket
import uuid
from datetime import datetime,timezone
from gateway import Gateway,Listener

class GatewayEmpresa(Gateway):
    def __init__(self,port):
        if port not in (2301,2302):raise ValueError('PUERTO_INVALIDO')
        self.ip='0.0.0.0'
        self.listener=Listener(self.ip,port)
    def healthy(self,port):
        try:
            with socket.create_connection(('127.0.0.1',port),timeout=3) as s:
                s.settimeout(3);s.sendall(b'GET /_health HTTP/1.0\r\nHost: local\r\n\r\n')
                return b' 200 ' in s.recv(512)
        except OSError:return False

def validar(order,identity,token):
    if not isinstance(order,dict) or set(order)!={'id','tenant_id','agente_id','puerto','vence_en','firma'}:raise ValueError('ORDEN_INVALIDA')
    fields=dict(order);signature=fields.pop('firma')
    if not isinstance(signature,str):raise ValueError('FIRMA_INVALIDA')
    expected=hmac.new(token.encode(),json.dumps(fields,sort_keys=True,separators=(',',':')).encode(),hashlib.sha256).hexdigest()
    if not hmac.compare_digest(signature,expected):raise ValueError('FIRMA_INVALIDA')
    uuid.UUID(fields['id'])
    if fields['tenant_id']!=identity['tenant_id'] or fields['agente_id']!=identity['agente_id'] or type(fields['puerto']) is not int or fields['puerto'] not in (2301,2302):raise ValueError('ORDEN_AJENA')
    expires=datetime.fromisoformat(fields['vence_en'])
    if expires.tzinfo is None or expires<=datetime.now(timezone.utc):raise ValueError('ORDEN_VENCIDA')
    return fields

class MtdRemoto:
    def __init__(self,emitter,base):
        if not 1024<=base<=65534:raise ValueError('BASE_INVALIDA')
        self.e=emitter;self.base=base
        self.e.db.execute('CREATE TABLE IF NOT EXISTS mtd_journal(id TEXT PRIMARY KEY,estado TEXT NOT NULL,resultado TEXT NOT NULL,confirmada INTEGER NOT NULL DEFAULT 0)')
        self.e.db.commit()
        self.gateway=GatewayEmpresa(int(self.e.meta('mtd_puerto') or 2301))
        with self.e.db:
            self.e.db.execute("UPDATE mtd_journal SET estado='revertida',resultado='PROCESO INTERRUMPIDO; PUERTO ANTERIOR RESTAURADO' WHERE estado='en_proceso'")
    def confirmar(self):
        for ident,state,result in self.e.db.execute('SELECT id,estado,resultado FROM mtd_journal WHERE confirmada=0').fetchall():
            ack=self.e.request('/v2/ack',{'id':ident,'estado':state,'resultado':result})
            if not ack.get('confirmada'):raise ValueError('ACK_MTD_INVALIDO')
            with self.e.db:self.e.db.execute('UPDATE mtd_journal SET confirmada=1 WHERE id=?',(ident,))
    def process(self,identity):
        self.confirmar()
        order=self.e.request('/v2/orden')['orden']
        if order:
            fields=validar(order,identity,self.e.token)
            found=self.e.db.execute('SELECT id FROM mtd_journal WHERE id=?',(fields['id'],)).fetchone()
            if not found:
                with self.e.db:self.e.db.execute("INSERT INTO mtd_journal(id,estado,resultado) VALUES (?,'en_proceso','')",(fields['id'],))
                state,result=self.gateway.change(fields['puerto'])
                with self.e.db:
                    self.e.setmeta('mtd_puerto',self.gateway.listener.port)
                    self.e.db.execute('UPDATE mtd_journal SET estado=?,resultado=? WHERE id=?',(state,result,fields['id']))
            else:
                with self.e.db:self.e.db.execute('UPDATE mtd_journal SET confirmada=0 WHERE id=?',(fields['id'],))
            self.confirmar()
        self.e.request('/v2/gateway',{'puerto':self.gateway.listener.port,'base':self.base})
