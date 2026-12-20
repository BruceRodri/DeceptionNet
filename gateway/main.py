"""GATEWAY MTD RESTRINGIDO AL SENUEL0 SSH DEL LABORATORIO."""
import logging
import ipaddress
import json
import os
import select
import socket
import threading
import time
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import psycopg
import redis

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
LOG = logging.getLogger('gateway')
PUERTOS = {2201, 2202, 2203}
DESTINO = ('cowrie', 2222)
PUERTO_ESTADO = 22999
KALI_RELAY_IP = ipaddress.ip_address(os.getenv('KALI_RELAY_BIND_IP', '192.168.56.1'))
KALI_LAB_NETWORK = ipaddress.ip_network(os.getenv('KALI_LAB_CIDR', '192.168.56.0/24'), strict=False)
REDIS = redis.Redis(host='redis', port=6379, decode_responses=True, socket_connect_timeout=5)


def origen_simulado(ip_texto):
    """El gateway es externo al host; solo Kali dentro de Host-Only cuenta como prueba real."""
    try:
        ip = ipaddress.ip_address(ip_texto)
        if ip.version == 6 and ip.ipv4_mapped:
            ip = ip.ipv4_mapped
        if ip.version != KALI_LAB_NETWORK.version:
            return True
        return ip == KALI_RELAY_IP or ip not in KALI_LAB_NETWORK
    except (TypeError, ValueError):
        return True


def retransmitir(cliente):
    """RECIBIR PROXY v1 DEL RELAY HOST Y COPIAR SSH SIN LEER CREDENCIALES."""
    try:
        cliente.settimeout(5)
        cabecera = bytearray()
        while not cabecera.endswith(b'\r\n') and len(cabecera) <= 108:
            fragmento = cliente.recv(1)
            if not fragmento:
                return
            cabecera.extend(fragmento)
        if len(cabecera) > 108:
            raise ValueError('CABECERA PROXY DEMASIADO LARGA')
        campos = cabecera.decode('ascii').strip().split()
        if len(campos) != 6 or campos[0] != 'PROXY' or campos[1] not in ('TCP4', 'TCP6'):
            raise ValueError('CABECERA PROXY INVALIDA')
        cliente_ip, _, cliente_puerto, puerto_publico = campos[2:]
        if int(puerto_publico) not in PUERTOS or not 1 <= int(cliente_puerto) <= 65535:
            raise ValueError('PUERTO PROXY INVALIDO')
        with cliente, socket.create_connection(DESTINO, timeout=4) as destino:
            # COWRIE SOLO VE EL GATEWAY COMO PEER. MAPEAR SU PUERTO DE CLIENTE
            # DE VUELTA A LA IP QUE LLEGO AL SOCKET PUBLICO DEL GATEWAY.
            puerto_proxy = destino.getsockname()[1]
            simulada = origen_simulado(cliente_ip)
            REDIS.set(f'dn:ssh:proxy-port:{puerto_proxy}',
                      f'{cliente_ip}|{int(simulada)}', ex=3600)
            LOG.info('SSH ENTRANTE IP=%s PUERTO=%s PUBLICO=%s', cliente_ip, cliente_puerto, puerto_publico)
            cliente.settimeout(None)
            destino.settimeout(None)
            while True:
                listos, _, _ = select.select([cliente, destino], [], [], 60)
                if not listos:
                    break
                for origen in listos:
                    datos = origen.recv(65536)
                    if not datos:
                        return
                    (destino if origen is cliente else cliente).sendall(datos)
    except (OSError, ValueError, redis.RedisError) as error:
        LOG.warning('CONEXION SSH NO PROCESADA: %s', type(error).__name__)
        return


class Escucha:
    def __init__(self, puerto):
        if puerto not in PUERTOS:
            raise ValueError('PUERTO FUERA DEL CATALOGO')
        self.socket = socket.socket()
        self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.socket.bind(('0.0.0.0', puerto))
        self.socket.listen(64)
        self.socket.settimeout(0.5)
        self.activa = True
        self.hilo = threading.Thread(target=self._aceptar, daemon=True)
        self.hilo.start()
        self.puerto = puerto

    def _aceptar(self):
        while self.activa:
            try:
                cliente, _ = self.socket.accept()
                threading.Thread(target=retransmitir, args=(cliente,), daemon=True).start()
            except socket.timeout:
                continue
            except OSError:
                break

    def cerrar(self):
        self.activa = False
        self.socket.close()
        self.hilo.join(timeout=2)


def verificar(puerto):
    """COMPROBAR EL NUEVO CAMINO HASTA EL SALUDO SSH DE COWRIE."""
    with socket.create_connection(('127.0.0.1', puerto), timeout=4) as cliente:
        cliente.sendall(f'PROXY TCP4 127.0.0.1 127.0.0.1 50000 {puerto}\r\n'.encode('ascii'))
        cliente.settimeout(4)
        return cliente.recv(256).startswith(b'SSH-')


class EstadoGateway:
    """Publicar solo el puerto MTD vigente al relé local de Windows."""
    def __init__(self):
        self._bloqueo = threading.Lock()
        self._puerto = None

    def guardar(self, puerto):
        with self._bloqueo:
            self._puerto = puerto

    def leer(self):
        with self._bloqueo:
            return self._puerto


ESTADO = EstadoGateway()


def iniciar_estado():
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != '/mtd':
                self.send_error(404)
                return
            contenido = json.dumps({'puerto_activo': ESTADO.leer()}).encode('ascii')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(contenido)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(contenido)

        def log_message(self, *_):
            return

    servidor = ThreadingHTTPServer(('0.0.0.0', PUERTO_ESTADO), Handler)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    LOG.info('ESTADO MTD DISPONIBLE SOLO POR EL PUERTO LOCAL %s', PUERTO_ESTADO)
    return servidor


def trabajar(db):
    """SER EL UNICO GATEWAY ACTIVO Y PROCESAR SOLICITUDES EN ORDEN."""
    if not db.execute('SELECT pg_try_advisory_lock(772120)').fetchone()[0]:
        raise RuntimeError('OTRO GATEWAY YA TIENE EL BLOQUEO')
    db.execute("UPDATE mtd_acciones SET estado='solicitada', detalle='RECUPERADA TRAS REINICIO' WHERE estado='en_proceso' AND tenant_id='lab' AND sensor='cowrie-ssh'")
    puerto = db.execute("SELECT puerto FROM mtd_config WHERE tenant_id='lab' AND sensor='cowrie-ssh'").fetchone()[0]
    # IDENTIFICAR LA IP DE SALIDA HACIA COWRIE PARA EXCLUIR LAS PRUEBAS DEL GATEWAY.
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as ruta:
        ruta.connect(DESTINO)
        gateway_ip = ruta.getsockname()[0]
    db.execute("UPDATE mtd_config SET gateway_ip=%s WHERE tenant_id='lab' AND sensor='cowrie-ssh'", (gateway_ip,))
    activa = Escucha(puerto)
    ESTADO.guardar(puerto)
    LOG.info('GATEWAY ACTIVO EN %s', puerto)
    try:
        while True:
            with db.transaction():
                fila = db.execute("""UPDATE mtd_acciones SET estado='en_proceso',iniciada_en=now()
                    WHERE id=(SELECT id FROM mtd_acciones WHERE estado='solicitada' AND tenant_id='lab'
                    AND sensor='cowrie-ssh' ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1)
                    RETURNING id,puerto_destino""").fetchone()
            if not fila:
                time.sleep(0.5)
                continue
            accion, nuevo = fila
            anterior = activa.puerto
            inicio = time.monotonic()
            candidata = None
            try:
                if nuevo != anterior:
                    candidata = Escucha(nuevo)
                if not verificar(nuevo):
                    raise OSError('EL DESTINO NO RESPONDIO CON UN SALUDO SSH')
                duracion = round((time.monotonic()-inicio)*1000)
                with db.transaction():
                    db.execute("UPDATE mtd_config SET puerto=%s,actualizado_en=now() WHERE tenant_id='lab' AND sensor='cowrie-ssh'", (nuevo,))
                    db.execute("""UPDATE mtd_acciones SET estado='aplicada',puerto_anterior=%s,
                        terminada_en=now(),duracion_ms=%s,detalle='SALUDO SSH VERIFICADO' WHERE id=%s""", (anterior,duracion,accion))
                if candidata:
                    antigua, activa = activa, candidata
                    antigua.cerrar()
                ESTADO.guardar(nuevo)
                LOG.info('ACCION %s APLICADA: %s -> %s EN %s MS', accion, anterior, nuevo, duracion)
            except (OSError, psycopg.Error) as error:
                if candidata:
                    candidata.cerrar()
                # LA ESCUCHA ANTERIOR SIGUE ABIERTA HASTA CONFIRMAR EL CAMBIO.
                estado = 'revertida' if candidata else 'fallida'
                try:
                    db.execute("""UPDATE mtd_acciones SET estado=%s,puerto_anterior=%s,terminada_en=now(),
                        duracion_ms=%s,detalle=%s WHERE id=%s""",
                        (estado,anterior,round((time.monotonic()-inicio)*1000),'VERIFICACION O CAMBIO FALLIDO',accion))
                except psycopg.Error:
                    raise
                LOG.warning('ACCION %s %s: %s', accion, estado, type(error).__name__)
    finally:
        ESTADO.guardar(None)
        activa.cerrar()


if __name__ == '__main__':
    clave = Path('/run/secrets/gateway_db_password').read_text(encoding='ascii').strip()
    estado_servidor = iniciar_estado()
    while True:
        try:
            with psycopg.connect(host='postgres',dbname=os.environ['POSTGRES_DB'],user='dn_mtd_gateway',
                                 password=clave,autocommit=True,connect_timeout=5) as db:
                trabajar(db)
        except (psycopg.Error, OSError, RuntimeError) as error:
            LOG.error('GATEWAY INTERRUMPIDO: %s; REINTENTO EN 5 SEGUNDOS', type(error).__name__)
            time.sleep(5)
