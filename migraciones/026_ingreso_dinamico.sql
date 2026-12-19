BEGIN;
ALTER TABLE agentes ADD COLUMN IF NOT EXISTS ultima_comunicacion timestamptz;
CREATE OR REPLACE FUNCTION autenticar_agente_remoto(p_hash bytea)
RETURNS TABLE(tenant_id text, agente_id bigint, sensor text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE t text; a bigint; s text;
BEGIN
 SELECT c.tenant_id,c.agente_id INTO t,a FROM public.agentes_credenciales c JOIN public.agentes g ON g.tenant_id=c.tenant_id AND g.id=c.agente_id
 WHERE c.token_hash=p_hash AND c.revocada_en IS NULL AND (c.vence_en IS NULL OR c.vence_en>now());
 IF a IS NULL THEN RETURN; END IF;
 s:='agente-'||a::text||'-web';
 INSERT INTO public.sensores_registro(tenant_id,nombre,agente_id,simulado) VALUES(t,s,a,false) ON CONFLICT ON CONSTRAINT sensores_registro_tenant_id_nombre_key DO NOTHING;
 UPDATE public.agentes SET ultima_comunicacion=now() WHERE id=a AND agentes.tenant_id=t;
 RETURN QUERY SELECT t,a,s;
END $$;
REVOKE ALL ON FUNCTION autenticar_agente_remoto(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION autenticar_agente_remoto(bytea) TO dn_ingreso_agentes;
-- La compatibilidad A/B requiere que sus agentes sigan registrados.
GRANT SELECT(id,tenant_id,nombre) ON agentes TO dn_ingreso_agentes;
INSERT INTO versiones_esquema(version) VALUES ('026_ingreso_dinamico') ON CONFLICT DO NOTHING;
COMMIT;
