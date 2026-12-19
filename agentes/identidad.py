"""Identidades de agentes: emisión, verificación y revocación por empresa.

Las operaciones usan la transacción de la conexión recibida; quien las invoque
controla commit o rollback. El secreto emitido solo se devuelve al llamador.
"""
import hashlib
import re
import secrets
from datetime import datetime, timezone

_PATRON = re.compile(r'dnag_[A-Za-z0-9_-]{43}\Z', re.ASCII)


def huella_credencial(credencial):
    """Rechazar secretos mal formados antes de consultar la base de datos."""
    if not isinstance(credencial, str) or not _PATRON.fullmatch(credencial):
        return None
    return hashlib.sha256(credencial.encode('ascii')).digest()


def emitir_credencial(db, tenant_id, agente_id, vence_en=None):
    """Crear un secreto aleatorio para un agente de la empresa indicada.

    Solo se guarda su huella. El secreto devuelto no puede recuperarse después.
    """
    if not isinstance(tenant_id, str) or not tenant_id or not isinstance(agente_id, int) or isinstance(agente_id, bool) or agente_id < 1:
        raise ValueError('IDENTIDAD_INVALIDA')
    if vence_en is not None:
        if not isinstance(vence_en, datetime) or vence_en.tzinfo is None or vence_en.utcoffset() is None or vence_en <= datetime.now(timezone.utc):
            raise ValueError('VENCIMIENTO_INVALIDO')
    token = 'dnag_' + secrets.token_urlsafe(32)
    fila = db.execute('''INSERT INTO agentes_credenciales (tenant_id, agente_id, token_hash, vence_en)
        SELECT tenant_id,id,%s,%s FROM agentes WHERE tenant_id=%s AND id=%s
        RETURNING id,creada_en,vence_en''', (huella_credencial(token), vence_en, tenant_id, agente_id)).fetchone()
    if not fila:
        raise ValueError('AGENTE_NO_ENCONTRADO')
    return {'id': fila[0], 'credencial': token, 'creada_en': fila[1], 'vence_en': fila[2]}


def identificar_credencial(db, credencial):
    """Obtener la empresa y agente desde una credencial activa, o None."""
    huella = huella_credencial(credencial)
    if huella is None:
        return None
    fila = db.execute('''SELECT c.id,c.tenant_id,c.agente_id,a.nombre
        FROM agentes_credenciales c JOIN agentes a ON a.tenant_id=c.tenant_id AND a.id=c.agente_id
        WHERE c.token_hash=%s AND c.revocada_en IS NULL
          AND (c.vence_en IS NULL OR c.vence_en>now())''', (huella,)).fetchone()
    if not fila:
        return None
    return {'credencial_id': fila[0], 'tenant_id': fila[1], 'agente_id': fila[2], 'nombre': fila[3]}


def revocar_credencial(db, tenant_id, agente_id, credencial_id):
    """Revocar solo una credencial que pertenezca a la empresa y agente indicados."""
    fila = db.execute('''UPDATE agentes_credenciales SET revocada_en=now()
        WHERE id=%s AND tenant_id=%s AND agente_id=%s AND revocada_en IS NULL
        RETURNING id''', (credencial_id, tenant_id, agente_id)).fetchone()
    return fila is not None
