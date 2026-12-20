BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_locales_usuario_global_key ON public.usuarios_locales(lower(usuario));
DROP INDEX IF EXISTS public.usuarios_locales_tenant_usuario_key;
INSERT INTO versiones_esquema(version) VALUES ('037_usuarios_unicos') ON CONFLICT DO NOTHING;
COMMIT;
