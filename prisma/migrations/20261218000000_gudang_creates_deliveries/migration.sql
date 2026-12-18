-- The warehouse prepares delivery notes (surat jalan), so it may create them.
-- Data only: matches ROLE_PERMISSIONS in lib/permissions.ts.
INSERT INTO "role_permissions" ("role", "module", "action")
VALUES ('gudang', 'pengiriman', 'create')
ON CONFLICT DO NOTHING;
