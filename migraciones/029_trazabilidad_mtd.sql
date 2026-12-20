BEGIN;
ALTER TABLE public.agente_ordenes ADD COLUMN IF NOT EXISTS solicitado_por text;
WITH evidencia AS (
  SELECT a.id, a.usuario_id,
         CASE WHEN a.detalle IS JSON OBJECT THEN a.detalle::jsonb END AS datos
  FROM public.auditoria_local a
  WHERE a.accion='agente.mtd' AND a.resultado='solicitada'
)
UPDATE public.agente_ordenes o
SET solicitado_por=(
  SELECT u.usuario FROM evidencia e JOIN public.usuarios_locales u ON u.id=e.usuario_id
  WHERE e.datos->>'orden'=o.id::text AND e.datos->>'empresa'=o.tenant_id
    AND e.datos->>'agente'=o.agente_id::text
  ORDER BY e.id LIMIT 1
)
WHERE o.solicitado_por IS NULL;
INSERT INTO versiones_esquema(version) VALUES ('029_trazabilidad_mtd') ON CONFLICT DO NOTHING;
COMMIT;
