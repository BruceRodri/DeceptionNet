"""ADAPTAR COWRIE AL ESQUEMA COMUN SIN COPIAR CONTRASEÑAS."""
import ipaddress
import os


def origen_simulado(origen):
    """Solo clasificar como externo el tráfico procedente de la red Host-Only de Kali."""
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
        # Hostnames, IP ausentes y orígenes fuera del laboratorio no cuentan como Kali.
        return True
def adaptar_cowrie(evento, raw_event_id):
    datos = {
        'tenant_id': 'lab', 'sensor': 'cowrie-ssh', 'raw_event_id': raw_event_id,
        'eventid': str(evento.get('eventid', '')), 'timestamp': str(evento.get('timestamp', '')),
        'src_ip': str(evento.get('src_ip', '')), 'session': str(evento.get('session', '')),
        'simulado': 'true' if evento.get('simulado') or origen_simulado(evento.get('src_ip')) else 'false',
    }
    if evento.get('username'):
        datos['username'] = str(evento['username'])
    if evento.get('eventid') == 'cowrie.command.input':
        datos['input'] = str(evento.get('input', ''))
    return datos
