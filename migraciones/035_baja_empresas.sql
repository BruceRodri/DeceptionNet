BEGIN;
ALTER TABLE public.organizaciones ADD COLUMN IF NOT EXISTS desactivada_en timestamptz;
GRANT UPDATE(desactivada_en) ON public.organizaciones TO dn_api_auth;
-- Serialize credential issuance against deactivation of the organization.
CREATE OR REPLACE FUNCTION public.credencial_empresa_activa() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  PERFORM 1 FROM public.organizaciones WHERE id=NEW.tenant_id AND desactivada_en IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'EMPRESA_DESACTIVADA' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.credencial_empresa_activa() FROM PUBLIC;
DROP TRIGGER IF EXISTS credencial_empresa_activa ON public.agentes_credenciales;
CREATE TRIGGER credencial_empresa_activa BEFORE INSERT ON public.agentes_credenciales
 FOR EACH ROW EXECUTE FUNCTION public.credencial_empresa_activa();
DROP TRIGGER IF EXISTS alta_agente_empresa_activa ON public.agentes;
CREATE TRIGGER alta_agente_empresa_activa BEFORE INSERT ON public.agentes FOR EACH ROW EXECUTE FUNCTION public.credencial_empresa_activa();
DROP TRIGGER IF EXISTS orden_empresa_activa ON public.agente_ordenes;
CREATE TRIGGER orden_empresa_activa BEFORE INSERT ON public.agente_ordenes FOR EACH ROW EXECUTE FUNCTION public.credencial_empresa_activa();
INSERT INTO versiones_esquema(version) VALUES ('035_baja_empresas') ON CONFLICT DO NOTHING;
COMMIT;
