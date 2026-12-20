BEGIN;
ALTER TABLE public.agentes ADD COLUMN IF NOT EXISTS retirado_en timestamptz;
GRANT UPDATE(retirado_en) ON public.agentes TO dn_api_auth;
INSERT INTO versiones_esquema(version) VALUES ('034_retiro_agentes') ON CONFLICT DO NOTHING;
COMMIT;
