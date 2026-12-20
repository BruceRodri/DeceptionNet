"""Relé TCP local para conservar el origen real visto desde Kali en Docker Desktop.

Escucha únicamente en la interfaz Host-Only. SSH y MariaDB usan PROXY protocol v1;
el portal HTTP recibe X-Forwarded-For controlado por este proceso.
"""
import logging
import http.client
import json
import os
import select
import socket
import socketserver
import threading
import time

HOST = os.getenv('KALI_RELAY_BIND_IP', '192.168.56.1')
ROUTES = {
    2201: (32201, 'proxy'),
    2202: (32202, 'proxy'),
    2203: (32203, 'proxy'),
    8088: (32808, 'http'),
    3307: (32307, 'proxy'),
}
SSH_PORTS = (2201, 2202, 2203)
logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
LOG = logging.getLogger('deceptionnet-host-relay')


def puente(origen, destino):
    """Copiar bytes en ambos sentidos hasta que un extremo cierre."""
    try:
        while True:
            listos, _, _ = select.select([origen, destino], [], [], 60)
            if not listos:
                return
            for actual in listos:
                datos = actual.recv(65536)
                if not datos:
                    return
                (destino if actual is origen else origen).sendall(datos)
    except OSError:
        return


def proxy_header(ip, source_port, public_port):
    familia = 'TCP6' if ':' in ip else 'TCP4'
    destino = '::1' if familia == 'TCP6' else '127.0.0.1'
    return f'PROXY {familia} {ip} {destino} {source_port} {public_port}\r\n'.encode('ascii')


def request_http(origen, ip):
    """Agregar una IP de origen verificada al primer request HTTP."""
    recibido = bytearray()
    while b'\r\n\r\n' not in recibido and len(recibido) <= 65536:
        parte = origen.recv(4096)
        if not parte:
            return b''
        recibido.extend(parte)
    if len(recibido) > 65536 or b'\r\n\r\n' not in recibido:
        raise ValueError('ENCABEZADO HTTP INVALIDO O DEMASIADO LARGO')
    cabecera, resto = bytes(recibido).split(b'\r\n\r\n', 1)
    lineas = cabecera.split(b'\r\n')
    lineas = [linea for linea in lineas if not linea.lower().startswith(b'x-forwarded-for:')]
    lineas.append(f'X-Forwarded-For: {ip}'.encode('ascii'))
    return b'\r\n'.join(lineas) + b'\r\n\r\n' + resto


class Handler(socketserver.BaseRequestHandler):
    def handle(self):
        cliente = self.request
        cliente_ip, cliente_puerto = cliente.getpeername()[:2]
        puerto_publico = self.server.public_port
        puerto_destino, modo = ROUTES[puerto_publico]
        upstream = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            upstream.settimeout(4)
            upstream.connect(('127.0.0.1', puerto_destino))
            if modo == 'http':
                cliente.settimeout(10)
                upstream.sendall(request_http(cliente, cliente_ip))
            else:
                upstream.sendall(proxy_header(cliente_ip, cliente_puerto, puerto_publico))
            cliente.settimeout(None)
            upstream.settimeout(None)
            LOG.info('RELAY %s:%s -> puerto %s', cliente_ip, cliente_puerto, puerto_publico)
            puente(cliente, upstream)
        except (OSError, ValueError) as error:
            LOG.info('RELAY CERRADO %s:%s puerto=%s causa=%s',
                     cliente_ip, cliente_puerto, puerto_publico, type(error).__name__)
        finally:
            upstream.close()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, address, public_port):
        self.public_port = public_port
        super().__init__(address, Handler)


def puerto_ssh_activo():
    """Consultar al gateway qué puerto publicar, sin crear sesiones SSH de prueba."""
    conexion = http.client.HTTPConnection('127.0.0.1', 32299, timeout=1)
    try:
        conexion.request('GET', '/mtd')
        respuesta = conexion.getresponse()
        if respuesta.status != 200:
            return None
        puerto = json.loads(respuesta.read()).get('puerto_activo')
        return puerto if puerto in SSH_PORTS else None
    except (OSError, ValueError, TypeError):
        return None
    finally:
        conexion.close()


def iniciar(puerto):
    servidor = Server((HOST, puerto), puerto)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    LOG.info('ESCUCHANDO %s:%s', HOST, puerto)
    return servidor


def detener(servidor):
    if servidor:
        servidor.shutdown()
        servidor.server_close()


def main():
    fijos = {}
    servidor_ssh = None
    actual_ssh = None
    try:
        fijos = {puerto: iniciar(puerto) for puerto in (8088, 3307)}
        LOG.info('PUBLICANDO SOLO EL PUERTO SSH ACTIVO DEL GATEWAY')
        while True:
            deseado = puerto_ssh_activo()
            if deseado != actual_ssh:
                detener(servidor_ssh)
                servidor_ssh = iniciar(deseado) if deseado else None
                actual_ssh = deseado
                LOG.info('PUERTO SSH PUBLICO ACTUAL: %s', deseado or 'ninguno')
            time.sleep(0.25)
    except OSError as error:
        LOG.error('NO SE PUDO ABRIR EL RELAY EN %s: %s', HOST, error)
        raise
    except KeyboardInterrupt:
        LOG.info('RELAY DETENIDO')
    finally:
        detener(servidor_ssh)
        for servidor in fijos.values():
            detener(servidor)


if __name__ == '__main__':
    main()
