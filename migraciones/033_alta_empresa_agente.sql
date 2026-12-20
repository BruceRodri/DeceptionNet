BEGIN;
CREATE TABLE IF NOT EXISTS public.activaciones_empresa (
 tenant_id text PRIMARY KEY REFERENCES public.organizaciones(id) ON DELETE CASCADE,
 codigo_hash text UNIQUE NOT NULL CHECK (codigo_hash ~ '^[a-f0-9]{64}$'),
 vence_en timestamptz NOT NULL,
 usada_en timestamptz
);
REVOKE ALL ON public.activaciones_empresa FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON public.activaciones_empresa TO dn_api_auth;
-- Existing callers can still create an administrator. The new flow passes
-- NULL for both account fields and creates the account at activation.
CREATE OR REPLACE FUNCTION public.registrar_empresa_panel(p_id text, p_nombre text, p_usuario text, p_hash text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE r text;
BEGIN
  IF p_id IS NULL OR p_id !~ '^org_[a-f0-9]{32}$' OR p_nombre IS NULL OR length(trim(p_nombre)) NOT BETWEEN 2 AND 80
    OR (p_usuario IS NULL) <> (p_hash IS NULL)
    OR (p_usuario IS NOT NULL AND (p_usuario !~ '^[a-zA-Z0-9_]{3,60}$' OR p_hash !~ '^scrypt\$32768\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{64}$'))
    THEN RAISE EXCEPTION 'REGISTRO_INVALIDO'; END IF;
  r := 'dn_rls_' || p_id;
  INSERT INTO public.organizaciones(id,nombre,simulada) VALUES (p_id,trim(p_nombre),true);
  IF p_usuario IS NOT NULL THEN
    INSERT INTO public.usuarios_locales(usuario,password_hash,rol,tenant_id) VALUES (p_usuario,p_hash,'admin',p_id);
  END IF;
  EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS',r);
  EXECUTE format('GRANT USAGE ON SCHEMA public TO %I',r);
  EXECUTE format('GRANT SELECT(id,sensor,tipo,fecha_evento,fecha_recepcion,ip_origen,simulado,tenant_id,usuario,comando,sesion) ON public.eventos TO %I',r);
  EXECUTE format('GRANT SELECT(id,evento_id,regla,severidad,descripcion,ip_origen,fecha_alerta,simulado,estado,umbral,ventana_segundos,cantidad,tenant_id) ON public.alertas TO %I',r);
  EXECUTE format('GRANT SELECT ON public.politicas_mtd,public.sensores_registro TO %I',r);
  EXECUTE format('GRANT SELECT(id,usuario_id,accion,resultado,fecha,detalle,tenant_id) ON public.auditoria_local TO %I',r);
  EXECUTE format('GRANT %I TO dn_api_auth WITH INHERIT FALSE, SET TRUE',r);
END $$;
REVOKE ALL ON FUNCTION public.registrar_empresa_panel(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_empresa_panel(text,text,text,text) TO dn_api_auth;
INSERT INTO versiones_esquema(version) VALUES ('033_alta_empresa_agente') ON CONFLICT DO NOTHING;
COMMIT;
