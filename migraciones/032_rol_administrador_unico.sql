-- DEJAR UN SOLO ROL Y REVOCAR CUENTAS DE ANALISTA EXISTENTES.
BEGIN;
UPDATE auditoria_local
SET usuario_id = NULL
WHERE usuario_id IN (SELECT id FROM usuarios_locales WHERE rol = 'analista');

DELETE FROM sesiones_locales
WHERE usuario_id IN (SELECT id FROM usuarios_locales WHERE rol = 'analista');

DELETE FROM usuarios_locales WHERE rol = 'analista';

ALTER TABLE usuarios_locales
  DROP CONSTRAINT IF EXISTS usuarios_locales_rol_check;
ALTER TABLE usuarios_locales
  ADD CONSTRAINT usuarios_locales_rol_check CHECK (rol = 'admin');
COMMIT;
