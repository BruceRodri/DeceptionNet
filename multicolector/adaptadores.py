"""ADAPTAR EVENTOS OPENCANARY AL ESQUEMA COMUN SIN COPIAR CREDENCIALES."""
import ipaddress
import os
from datetime import datetime, timezone


def origen_simulado(origen):
    """Solo clasificar como externo el origen que llega por la red Host-Only de Kali."""
    try:
        ip = ipaddress.ip_address(str(origen).strip())
        if ip.version == 6 and ip.ipv4_mapped:
            ip = ip.ipv4_mapped
        host = ipaddress.ip_address(os.getenv('KALI_RELAY_BIND_IP', '192.168.56.1'))
        red = ipaddress.ip_network(os.getenv('KALI_LAB_CIDR', '192.168.56.0/24'), strict=False)
        if ip.version != red.version:
            return True
        return ip == host or ip not in red
    except (TypeError, ValueError):
        return True


def adaptar_opencanary(evento, sensor, raw_event_id):
    """SELECCIONAR SOLO METADATOS PERMITIDOS DE UN EVENTO DE RED."""
    origen = str(evento.get('src_host', '')).strip()
    codigo = evento.get('logtype')
    if not origen or not isinstance(codigo, int):
        return None
    fecha = datetime.fromisoformat(str(evento['utc_time']).replace('Z', '+00:00'))
    if fecha.tzinfo is None:
        fecha = fecha.replace(tzinfo=timezone.utc)
    servicio = 'http' if sensor == 'canary-web' else 'mysql'
    simulado = origen_simulado(origen)
    datos = {'tenant_id': 'lab', 'sensor': sensor, 'raw_event_id': raw_event_id,
            'eventid': f'opencanary.{servicio}.{codigo}',
            'timestamp': fecha.isoformat(), 'src_ip': origen, 'session': '',
            'simulado': 'true' if simulado else 'false'}
    if evento.get('username'):
        datos['username'] = str(evento['username'])[:80]
    return datos
