-- Phase 2.3 performance migration.
-- Pending owner approval. Do not apply to the live database from this change set.
-- Source: live Performance Advisor exports dated 2026-12-24.
-- Warnings: 253 auth_rls_initplan, 90 multiple_permissive_policies, 25 duplicate_index.
-- Info: 368 unused_index, 154 unindexed_foreign_keys, 3 no_primary_key.

BEGIN;

-- 1) Drop exact duplicate indexes. Unique constraints and primary keys are preserved.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_billing_history_org_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_billing_history_organization_id')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_billing_history_organization_id' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_billing_history_organization_id';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_blueprint_analyses_user_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_blueprint_user')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_blueprint_user' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_blueprint_user';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_board_meetings_company_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_board_meetings_company')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_board_meetings_company' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_board_meetings_company';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_capa_records_user_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'capa_records_user_id')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'capa_records_user_id' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.capa_records_user_id';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_employees_company_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_employees_company')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_employees_company' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_employees_company';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_employees_tc_number')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_employees_tc')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_employees_tc' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_employees_tc';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_findings_user_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'findings_user_id_idx')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'findings_user_id_idx' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.findings_user_id_idx';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_hazard_analyses_user_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'hazard_analyses_user_id')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'hazard_analyses_user_id' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.hazard_analyses_user_id';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_health_surveillance_records_company_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_health_records_company_id')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_health_records_company_id' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_health_records_company_id';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_health_surveillance_records_employee_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_health_records_employee_id')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_health_records_employee_id' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_health_records_employee_id';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_health_surveillance_records_user_exam')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_health_records_user_next_exam')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_health_records_user_next_exam' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_health_records_user_next_exam';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_isgkatip_assignments_company_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_assignments_company')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_assignments_company' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_assignments_company';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_isgkatip_companies_org_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_isgkatip_companies_org')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_isgkatip_companies_org' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_isgkatip_companies_org';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_isgkatip_companies_org_osgb_active')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_isgkatip_companies_org_managed')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_isgkatip_companies_org_managed' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_isgkatip_companies_org_managed';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_isgkatip_companies_sgk_no')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_isgkatip_companies_sgk')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_isgkatip_companies_sgk' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_isgkatip_companies_sgk';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'isgkatip_companies_org_id_sgk_no_key')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'unique_org_sgk')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'unique_org_sgk' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.unique_org_sgk';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_isgkatip_flags_company_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_compliance_flags_company')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_compliance_flags_company' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_compliance_flags_company';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_isgkatip_predictive_company_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_predictive_alerts_company')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_predictive_alerts_company' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_predictive_alerts_company';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_client_portal_links_org_company')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_client_portal_links_org_company_active')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_osgb_client_portal_links_org_company_active' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_osgb_client_portal_links_org_company_active';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_company_portal_accounts_company_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_company_portal_accounts_company')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_osgb_company_portal_accounts_company' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_osgb_company_portal_accounts_company';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_finance_records_company_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_finance_records_company_id_v2')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_osgb_finance_records_company_id_v2' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_osgb_finance_records_company_id_v2';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_finance_records_organization_id')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_finance_records_organization_id_v2')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_osgb_finance_records_organization_id_v2' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_osgb_finance_records_organization_id_v2';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_finance_records_period')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_finance_records_period_v2')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_osgb_finance_records_period_v2' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_osgb_finance_records_period_v2';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_finance_records_unique_company_period')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_finance_records_unique_company_period_v2')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_osgb_finance_records_unique_company_period_v2' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_osgb_finance_records_unique_company_period_v2';
  END IF;
END $$;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_personnel_certificate_expiry')
     AND EXISTS (SELECT 1 FROM pg_class WHERE relname = 'idx_osgb_personnel_cert_expiry')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'idx_osgb_personnel_cert_expiry' AND contype IN ('p','u')
     ) THEN
    EXECUTE 'DROP INDEX IF EXISTS public.idx_osgb_personnel_cert_expiry';
  END IF;
END $$;

-- 2) Add covering indexes for unindexed foreign keys on ordinary tables.
-- Backup tables and views are skipped. Existing leading-column indexes are left untouched.
DO $$
DECLARE
  r record;
  cols text;
  idx_name text;
  has_cover boolean;
BEGIN
  FOR r IN
    SELECT
      n.nspname AS schema_name,
      c.relname AS table_name,
      con.conname AS constraint_name,
      con.conkey AS column_numbers,
      c.oid AS table_oid
    FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.contype = 'f'
      AND n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relname NOT LIKE '%backup%'
  LOOP
    SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY x.ordinality)
      INTO cols
    FROM unnest(r.column_numbers) WITH ORDINALITY AS x(attnum, ordinality)
    JOIN pg_attribute a ON a.attrelid = r.table_oid AND a.attnum = x.attnum;

    SELECT EXISTS (
      SELECT 1
      FROM pg_index i
      WHERE i.indrelid = r.table_oid
        AND i.indisvalid
        AND (i.indkey::smallint[])[0:array_length(r.column_numbers, 1) - 1] = r.column_numbers
    ) INTO has_cover;

    IF NOT has_cover AND cols IS NOT NULL THEN
      idx_name := left('idx_' || r.table_name || '_' || replace(r.constraint_name, r.table_name || '_', ''), 63);
      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I.%I (%s)', idx_name, r.schema_name, r.table_name, cols);
    END IF;
  END LOOP;
END $$;

-- 3) Wrap auth helpers so RLS evaluates them once per statement.
-- Policy commands, roles, and boolean logic stay unchanged.
CREATE OR REPLACE FUNCTION pg_temp.phase23_wrap_auth_calls(expr text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  result text := expr;
BEGIN
  IF result IS NULL THEN
    RETURN NULL;
  END IF;

  result := replace(result, '(select auth.uid())', '__PHASE23_UID__');
  result := replace(result, '(SELECT auth.uid())', '__PHASE23_UID__');
  result := replace(result, '(select auth.role())', '__PHASE23_ROLE__');
  result := replace(result, '(SELECT auth.role())', '__PHASE23_ROLE__');
  result := replace(result, '(select auth.jwt())', '__PHASE23_JWT__');
  result := replace(result, '(SELECT auth.jwt())', '__PHASE23_JWT__');
  result := replace(result, '(select auth.email())', '__PHASE23_EMAIL__');
  result := replace(result, '(SELECT auth.email())', '__PHASE23_EMAIL__');

  result := replace(result, 'auth.uid()', '(select auth.uid())');
  result := replace(result, 'auth.role()', '(select auth.role())');
  result := replace(result, 'auth.jwt()', '(select auth.jwt())');
  result := replace(result, 'auth.email()', '(select auth.email())');

  result := replace(result, '__PHASE23_UID__', '(select auth.uid())');
  result := replace(result, '__PHASE23_ROLE__', '(select auth.role())');
  result := replace(result, '__PHASE23_JWT__', '(select auth.jwt())');
  result := replace(result, '__PHASE23_EMAIL__', '(select auth.email())');
  RETURN result;
END;
$$;

DO $$
DECLARE
  pol record;
  new_qual text;
  new_check text;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    new_qual := pg_temp.phase23_wrap_auth_calls(pol.qual);
    new_check := pg_temp.phase23_wrap_auth_calls(pol.with_check);

    IF new_qual IS NOT DISTINCT FROM pol.qual AND new_check IS NOT DISTINCT FROM pol.with_check THEN
      CONTINUE;
    END IF;

    IF new_qual IS NOT NULL AND new_check IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s) WITH CHECK (%s)', pol.policyname, pol.schemaname, pol.tablename, new_qual, new_check);
    ELSIF new_qual IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I USING (%s)', pol.policyname, pol.schemaname, pol.tablename, new_qual);
    ELSIF new_check IS NOT NULL THEN
      EXECUTE format('ALTER POLICY %I ON %I.%I WITH CHECK (%s)', pol.policyname, pol.schemaname, pol.tablename, new_check);
    END IF;
  END LOOP;
END $$;

COMMIT;
