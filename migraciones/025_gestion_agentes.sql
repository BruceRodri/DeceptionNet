BEGIN;
GRANT SELECT,INSERT ON agentes TO dn_api_auth;
GRANT USAGE ON SEQUENCE agentes_id_seq,agentes_credenciales_id_seq TO dn_api_auth;
GRANT SELECT(id,tenant_id,agente_id,creada_en,vence_en,revocada_en),INSERT ON agentes_credenciales TO dn_api_auth;
GRANT UPDATE(revocada_en) ON agentes_credenciales TO dn_api_auth;
INSERT INTO versiones_esquema(version) VALUES ('025_gestion_agentes') ON CONFLICT DO NOTHING;
COMMIT;
