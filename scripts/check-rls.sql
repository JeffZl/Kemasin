-- Fails (raises) if any table in the public schema has Row Level Security disabled.
-- Run after migrations: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/check-rls.sql
DO $$
DECLARE
  missing text;
BEGIN
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
    INTO missing
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relkind IN ('r', 'p')
     AND NOT c.relrowsecurity;

  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'Row Level Security is disabled on: %. Add "ALTER TABLE ... ENABLE ROW LEVEL SECURITY;" to the migration.', missing;
  END IF;

  RAISE NOTICE 'RLS check passed: every public table has RLS enabled.';
END $$;
