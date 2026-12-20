BEGIN;
GRANT SELECT (sesion) ON public.eventos TO dn_rls_lab,dn_rls_empresa_a,dn_rls_empresa_b;
DO $$ DECLARE r text; BEGIN
  FOR r IN SELECT rolname FROM pg_roles WHERE rolname ~ '^dn_rls_org_[a-f0-9]{32}$' LOOP
    EXECUTE format('GRANT SELECT(sesion) ON public.eventos TO %I',r);
  END LOOP;
END $$;
INSERT INTO versiones_esquema(version) VALUES ('030_sesion_ssh') ON CONFLICT DO NOTHING;
COMMIT;
