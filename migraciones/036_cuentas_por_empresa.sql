BEGIN;
ALTER TABLE public.usuarios_locales ADD COLUMN IF NOT EXISTS nombre_perfil text;
ALTER TABLE public.usuarios_locales DROP CONSTRAINT IF EXISTS usuarios_locales_usuario_key;
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_locales_tenant_usuario_key ON public.usuarios_locales(tenant_id,usuario);
GRANT UPDATE(usuario,password_hash,nombre_perfil) ON public.usuarios_locales TO dn_api_auth;
INSERT INTO versiones_esquema(version) VALUES ('036_cuentas_por_empresa') ON CONFLICT DO NOTHING;
COMMIT;
