BEGIN;
ALTER TABLE agentes ADD COLUMN IF NOT EXISTS mtd_puerto integer;
ALTER TABLE agentes ADD COLUMN IF NOT EXISTS puerto_web_base integer;
CREATE TABLE IF NOT EXISTS agente_ordenes (
 id uuid PRIMARY KEY,tenant_id text NOT NULL,agente_id bigint NOT NULL,
 puerto integer NOT NULL CHECK(puerto IN (2301,2302)),clave uuid NOT NULL,
 estado text NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente','entregada','aplicada','fallida','revertida','caducada','sin_confirmacion')),
 creada_en timestamptz NOT NULL DEFAULT now(),vence_en timestamptz NOT NULL,
 confirmada_en timestamptz,resultado text,
 FOREIGN KEY(tenant_id,agente_id) REFERENCES agentes(tenant_id,id) ON DELETE CASCADE,
 UNIQUE(tenant_id,clave)
);
CREATE UNIQUE INDEX IF NOT EXISTS agente_orden_en_curso ON agente_ordenes(agente_id) WHERE estado IN ('pendiente','entregada');
GRANT SELECT,INSERT ON agente_ordenes TO dn_api_auth;
GRANT UPDATE(estado) ON agente_ordenes TO dn_api_auth;
CREATE OR REPLACE FUNCTION tomar_orden_agente(p_hash bytea)
RETURNS SETOF agente_ordenes LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE a bigint;
BEGIN
 SELECT c.agente_id INTO a FROM public.agentes_credenciales c WHERE c.token_hash=p_hash AND c.revocada_en IS NULL AND (c.vence_en IS NULL OR c.vence_en>now());
 IF a IS NULL THEN RETURN; END IF;
 UPDATE public.agente_ordenes SET estado=CASE WHEN estado='pendiente' THEN 'caducada' ELSE 'sin_confirmacion' END WHERE agente_id=a AND estado IN ('pendiente','entregada') AND vence_en<=now();
 RETURN QUERY UPDATE public.agente_ordenes SET estado='entregada' WHERE id=(SELECT o.id FROM public.agente_ordenes o WHERE o.agente_id=a AND o.estado IN ('pendiente','entregada') AND o.vence_en>now() ORDER BY o.creada_en LIMIT 1 FOR UPDATE) RETURNING *;
END $$;
CREATE OR REPLACE FUNCTION confirmar_orden_agente(p_hash bytea,p_id uuid,p_estado text,p_resultado text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE a bigint; found_id uuid;
BEGIN
 IF p_estado NOT IN ('aplicada','fallida','revertida') OR length(p_resultado)>160 THEN RETURN false; END IF;
 SELECT c.agente_id INTO a FROM public.agentes_credenciales c WHERE c.token_hash=p_hash AND c.revocada_en IS NULL AND (c.vence_en IS NULL OR c.vence_en>now());
 IF a IS NULL THEN RETURN false; END IF;
 UPDATE public.agente_ordenes SET estado=p_estado,resultado=p_resultado,confirmada_en=now() WHERE id=p_id AND agente_id=a AND estado IN ('entregada','sin_confirmacion') RETURNING id INTO found_id;
 RETURN found_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.agente_ordenes WHERE id=p_id AND agente_id=a AND estado=p_estado AND resultado=p_resultado);
END $$;
CREATE OR REPLACE FUNCTION informar_gateway_agente(p_hash bytea,p_puerto integer,p_base integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE a bigint;
BEGIN
 IF p_puerto NOT IN (2301,2302) OR p_base NOT BETWEEN 1024 AND 65534 THEN RETURN false; END IF;
 SELECT c.agente_id INTO a FROM public.agentes_credenciales c WHERE c.token_hash=p_hash AND c.revocada_en IS NULL AND (c.vence_en IS NULL OR c.vence_en>now());
 IF a IS NULL THEN RETURN false; END IF;
 UPDATE public.agentes SET mtd_puerto=p_puerto,puerto_web_base=p_base,ultima_comunicacion=now() WHERE id=a;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION tomar_orden_agente(bytea),confirmar_orden_agente(bytea,uuid,text,text),informar_gateway_agente(bytea,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tomar_orden_agente(bytea),confirmar_orden_agente(bytea,uuid,text,text),informar_gateway_agente(bytea,integer,integer) TO dn_ingreso_agentes;
INSERT INTO versiones_esquema(version) VALUES ('028_mtd_agentes') ON CONFLICT DO NOTHING;
COMMIT;
