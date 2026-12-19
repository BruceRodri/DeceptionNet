"""Ingreso de agentes registrados. La credencial fija empresa y sensor."""
import hashlib
import hmac
import uuid
import ipaddress
import json
from datetime import datetime, timezone, timedelta
import psycopg
import redis
from identidad import huella_credencial


def atender_v2(handler, connectdb, push):
    if handler.path not in ('/v2/identidad', '/v2/eventos', '/v2/estado', '/v2/orden', '/v2/ack', '/v2/gateway'):
        handler.reply(404, {'error': 'NO_ENCONTRADO'})
        return
    try:
        header = handler.headers.get('Authorization', '')
        huella = huella_credencial(header[7:] if header.startswith('Bearer ') else None)
        if huella is None:
            return handler.reply(401, {'error': 'NO_AUTENTICADO'})
        if handler.path in ('/v2/orden','/v2/ack','/v2/gateway'):
            with connectdb() as db:
                identity=db.execute('SELECT * FROM autenticar_agente_remoto(%s)',(huella,)).fetchone()
                if not identity:return handler.reply(401,{'error':'NO_AUTENTICADO'})
                if handler.path=='/v2/orden' and handler.command=='GET':
                    row=db.execute('SELECT id,tenant_id,agente_id,puerto,vence_en FROM tomar_orden_agente(%s)',(huella,)).fetchone()
                    if not row:return handler.reply(200,{'orden':None})
                    order={'id':str(row[0]),'tenant_id':row[1],'agente_id':row[2],'puerto':row[3],'vence_en':row[4].isoformat()}
                    raw=json.dumps(order,sort_keys=True,separators=(',',':')).encode()
                    order['firma']=hmac.new(header[7:].encode(),raw,hashlib.sha256).hexdigest()
                    return handler.reply(200,{'orden':order})
                if handler.command!='POST':return handler.reply(405,{'error':'METODO_NO_PERMITIDO'})
                size=int(handler.headers.get('Content-Length','0'))
                if handler.headers.get('Transfer-Encoding') or not 1<=size<=1024:raise ValueError()
                handler.connection.settimeout(10);body=json.loads(handler.rfile.read(size))
                if handler.path=='/v2/ack':
                    if not isinstance(body,dict) or set(body)!={'id','estado','resultado'} or not isinstance(body['id'],str) or body['estado'] not in ('aplicada','fallida','revertida') or not isinstance(body['resultado'],str) or len(body['resultado'])>160:raise ValueError()
                    accepted=db.execute('SELECT confirmar_orden_agente(%s,%s,%s,%s)',(huella,str(uuid.UUID(body['id'])),body['estado'],body['resultado'])).fetchone()[0]
                elif handler.path=='/v2/gateway':
                    if not isinstance(body,dict) or set(body)!={'puerto','base'} or type(body['puerto']) is not int or body['puerto'] not in (2301,2302) or type(body['base']) is not int or not 1024<=body['base']<=65534:raise ValueError()
                    accepted=db.execute('SELECT informar_gateway_agente(%s,%s,%s)',(huella,body['puerto'],body['base'])).fetchone()[0]
                else:return handler.reply(405,{'error':'METODO_NO_PERMITIDO'})
                return handler.reply(200 if accepted else 409,{'confirmada':accepted})
        if handler.command == 'POST' and handler.path == '/v2/estado':
            size=int(handler.headers.get('Content-Length','0'))
            if handler.headers.get('Transfer-Encoding') or not 1<=size<=1024:raise ValueError()
            handler.connection.settimeout(10)
            status=json.loads(handler.rfile.read(size))
            if not isinstance(status,dict) or set(status)!={'estado','detalle'} or status['estado'] not in ('operativo','error') or status['detalle'] not in ('listo','fuente_ausente','archivo_modificado','envio_pendiente','datos_invalidos'):raise ValueError()
            with connectdb() as db:
                accepted=db.execute('SELECT registrar_estado_agente(%s,%s,%s)',(huella,status['estado'],status['detalle'])).fetchone()[0]
            return handler.reply(200 if accepted else 401,{'registrado':accepted})
        if handler.command == 'GET' and handler.path == '/v2/identidad':
            items = None
        elif handler.command == 'POST' and handler.path == '/v2/eventos':
            size = int(handler.headers.get('Content-Length', '0'))
            if handler.headers.get('Transfer-Encoding') or not 1 <= size <= 32768:
                raise ValueError()
            handler.connection.settimeout(10)
            body = json.loads(handler.rfile.read(size))
            if not isinstance(body, dict) or set(body) != {'eventos'}:
                raise ValueError()
            items = body['eventos']
            if not isinstance(items, list) or not 1 <= len(items) <= 20:
                raise ValueError()
            for item in items:
                if not isinstance(item, dict) or set(item) != {'id', 'timestamp', 'ip_origen'}:
                    raise ValueError()
                if not isinstance(item['id'], str) or len(item['id']) != 64 or any(c not in '0123456789abcdef' for c in item['id']):
                    raise ValueError()
                if not isinstance(item['timestamp'], str) or len(item['timestamp']) > 64 or not isinstance(item['ip_origen'], str):
                    raise ValueError()
                stamp = datetime.fromisoformat(item['timestamp'].replace('Z', '+00:00'))
                if stamp.tzinfo is None or stamp > datetime.now(timezone.utc)+timedelta(minutes=5):
                    raise ValueError()
                ipaddress.ip_address(item['ip_origen'])
        else:
            return handler.reply(405, {'error': 'METODO_NO_PERMITIDO'})
        with connectdb() as db:
            identity = db.execute('SELECT * FROM autenticar_agente_remoto(%s)', (huella,)).fetchone()
        if not identity:
            return handler.reply(401, {'error': 'NO_AUTENTICADO'})
        tenant, agent, sensor = identity
        if items is None:
            return handler.reply(200, {'tenant_id': tenant, 'agente_id': agent, 'sensor': sensor, 'tipo': 'honeypot.http.request'})
        for item in items:
            raw = hashlib.sha256(f'{agent}:{item["id"]}'.encode()).hexdigest()
            fields = {'tenant_id': tenant, 'sensor': sensor, 'raw_event_id': raw,
                      'eventid': 'honeypot.http.request', 'timestamp': item['timestamp'],
                      'src_ip': item['ip_origen'], 'simulado': 'false'}
            args = [item['id']]
            for key, value in fields.items():
                args.extend((key, value))
            push(keys=['dn:eventos', f'dn:agente:v2:{agent}:ids'], args=args)
        handler.reply(200, {'aceptados': [item['id'] for item in items]})
    except (ValueError, TypeError, KeyError, UnicodeError):
        handler.reply(400, {'error': 'LOTE_INVALIDO'})
    except (OSError, psycopg.Error, redis.RedisError):
        handler.reply(503, {'error': 'SERVICIO_NO_DISPONIBLE'})
