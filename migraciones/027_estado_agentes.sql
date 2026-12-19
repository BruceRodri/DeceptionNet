BEGIN;
ALTER TABLE agentes ADD COLUMN IF NOT EXISTS ultimo_estado text;
ALTER TABLE agentes ADD COLUMN IF NOT EXISTS ultimo_detalle text;
CREATE OR REPLACE FUNCTION registrar_estado_agente(p_hash bytea,p_estado text,p_detalle text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE a bigint;
BEGIN
 IF p_estado NOT IN ('operativo','error') OR p_detalle NOT IN ('listo','fuente_ausente','archivo_modificado','envio_pendiente','datos_invalidos') THEN RETURN false; END IF;
 SELECT c.agente_id INTO a FROM public.agentes_credenciales c WHERE c.token_hash=p_hash AND c.revocada_en IS NULL AND (c.vence_en IS NULL OR c.vence_en>now());
 IF a IS NULL THEN RETURN false; END IF;
 UPDATE public.agentes SET ultimo_estado=p_estado,ultimo_detalle=p_detalle,ultima_comunicacion=now() WHERE id=a;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION registrar_estado_agente(bytea,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION registrar_estado_agente(bytea,text,text) TO dn_ingreso_agentes;
INSERT INTO versiones_esquema(version) VALUES ('027_estado_agentes') ON CONFLICT DO NOTHING;
COMMIT;
