BEGIN;
ALTER TABLE public.agentes ADD COLUMN IF NOT EXISTS instalador_preparado_en timestamptz;
GRANT UPDATE(instalador_preparado_en) ON public.agentes TO dn_api_auth;
-- Recover already prepared installers from existing internal audit records.
UPDATE public.agentes a SET instalador_preparado_en=x.fecha
FROM (
 SELECT substring(detalle from '"empresa"[[:space:]]*:[[:space:]]*"([^"]+)"') AS empresa,
        substring(detalle from '"agente"[[:space:]]*:[[:space:]]*"?([0-9]+)') AS agente,
        max(fecha) AS fecha
 FROM public.auditoria_local WHERE accion='agente.instalador' AND resultado='descargado'
 GROUP BY 1,2
) x WHERE x.empresa=a.tenant_id AND x.agente=a.id::text AND a.instalador_preparado_en IS NULL;

CREATE TABLE IF NOT EXISTS public.configuracion_alertas_empresa (
 tenant_id text PRIMARY KEY REFERENCES public.organizaciones(id) ON DELETE CASCADE CHECK(tenant_id <> 'lab'),
 umbral integer NOT NULL CHECK(umbral BETWEEN 1 AND 1000),
 ventana_segundos integer NOT NULL CHECK(ventana_segundos BETWEEN 10 AND 86400),
 actualizado_en timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.configuracion_alertas_empresa FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE ON public.configuracion_alertas_empresa TO dn_api_auth;
INSERT INTO versiones_esquema(version) VALUES ('038_alertas_empresa_instalacion') ON CONFLICT DO NOTHING;
COMMIT;
