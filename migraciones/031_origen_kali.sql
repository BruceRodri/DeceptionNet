-- Clasificar las pruebas previas generadas desde Windows o Docker como simuladas.
-- El tráfico real de Kali en Host-Only (192.168.56.0/24, excepto el host .1) se conserva.
BEGIN;
UPDATE eventos
SET simulado = true
WHERE tenant_id = 'lab'
  AND sensor IN ('cowrie-ssh', 'canary-web', 'canary-bd')
  AND ip_origen IN ('localhost', '127.0.0.1', '::1', '192.168.56.1', '172.27.0.1', '172.27.0.5')
  AND simulado = false;

UPDATE alertas a
SET simulado = true
FROM eventos e
WHERE e.id = a.evento_id
  AND e.tenant_id = 'lab'
  AND e.sensor IN ('cowrie-ssh', 'canary-web', 'canary-bd')
  AND a.ip_origen IN ('localhost', '127.0.0.1', '::1', '192.168.56.1', '172.27.0.1', '172.27.0.5')
  AND a.simulado = false;

INSERT INTO versiones_esquema(version) VALUES ('031_origen_kali') ON CONFLICT DO NOTHING;
COMMIT;
