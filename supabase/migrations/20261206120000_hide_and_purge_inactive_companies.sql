begin;

-- Inactive companies and employees must never leak through an older or
-- insufficiently filtered client query. Restrictive policies are ANDed with
-- every permissive policy already present on these tables.
drop policy if exists "Company reads require active workspace" on public.companies;
create policy "Company reads require active workspace"
on public.companies
as restrictive
for select
to authenticated
using (
  coalesce(is_active, true) = true
  and (
    (organization_id is not null and public.is_active_workspace_member(organization_id))
    or (organization_id is null and user_id = auth.uid())
  )
);

drop policy if exists "Employee reads require active workspace" on public.employees;
create policy "Employee reads require active workspace"
on public.employees
as restrictive
for select
to authenticated
using (
  coalesce(is_active, true) = true
  and exists (
    select 1
    from public.companies company
    where company.id = employees.company_id
      and coalesce(company.is_active, true) = true
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (
          company.organization_id is null
          and company.user_id = auth.uid()
          and employees.user_id = auth.uid()
        )
      )
  )
);

-- Soft-deleted ISG-KATIP rows must not be visible through ordinary table
-- queries. The dedicated deletion-history view remains available to its
-- authorized management flow.
drop policy if exists "Deleted ISG-KATIP companies are hidden" on public.isgkatip_companies;
create policy "Deleted ISG-KATIP companies are hidden"
on public.isgkatip_companies
as restrictive
for select
to authenticated
using (coalesce(is_deleted, false) = false);

create or replace function public.purge_company_records_internal(p_company_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_table text;
  v_rows integer := 0;
  v_total integer := 0;
  v_company_rows integer := 0;
  v_linked_osgb_rows integer := 0;
begin
  if p_company_id is null then
    raise exception 'company_id_required' using errcode = '22023';
  end if;

  -- Delete every known company-owned record instead of leaving historical
  -- rows detached through ON DELETE SET NULL. Missing optional phase tables
  -- are skipped so the function remains deployable across staged projects.
  foreach v_table in array array[
    'ppe_delivery_confirmations',
    'ppe_inspections',
    'ai_capa_analyses',
    'inspections',
    'capa_activity_logs',
    'capa_records',
    'risk_assessments',
    'profile_notes',
    'certificates',
    'assignment_letters',
    'ppe_assignments',
    'health_surveillance_records',
    'document_analyses',
    'adep_plans',
    'company_assignments',
    'trainings',
    'company_documents',
    'company_follow_ups',
    'saved_risk_items',
    'company_visits',
    'training_attendance_records',
    'suggestion_ledger_records',
    'orientation_training_records',
    'emergency_drill_reports',
    'disciplinary_notice_records',
    'incident_investigation_reports',
    'work_permit_records',
    'ek2_medical_exam_records',
    'ppe_zimmet_records',
    'training_question_sets'
  ] loop
    if to_regclass('public.' || v_table) is not null
       and exists (
         select 1
         from information_schema.columns
         where table_schema = 'public'
           and table_name = v_table
           and column_name = 'company_id'
       ) then
      execute format('delete from public.%I where company_id = $1', v_table)
        using p_company_id;
      get diagnostics v_rows = row_count;
      v_total := v_total + v_rows;
    end if;
  end loop;

  -- Legacy reports keep the company reference inside JSON content instead of
  -- a foreign-key column. Remove both historical key variants when present.
  if to_regclass('public.reports') is not null
     and exists (
       select 1
       from information_schema.columns
       where table_schema = 'public'
         and table_name = 'reports'
         and column_name = 'content'
     ) then
    delete from public.reports
    where content ->> 'company_id' = p_company_id::text
       or content ->> 'companyId' = p_company_id::text;
    get diagnostics v_rows = row_count;
    v_total := v_total + v_rows;
  end if;

  -- The OSGB source can be bridged to the canonical company. Deleting the
  -- linked source row also removes its cascade-owned visits, tasks and portal
  -- records so the customer cannot see stale operational data.
  if to_regclass('public.isgkatip_companies') is not null
     and exists (
       select 1
       from information_schema.columns
       where table_schema = 'public'
         and table_name = 'isgkatip_companies'
         and column_name = 'canonical_company_id'
     ) then
    delete from public.isgkatip_companies
    where canonical_company_id = p_company_id;
    get diagnostics v_linked_osgb_rows = row_count;
    v_total := v_total + v_linked_osgb_rows;
  end if;

  delete from public.employees where company_id = p_company_id;
  get diagnostics v_rows = row_count;
  v_total := v_total + v_rows;

  delete from public.companies where id = p_company_id;
  get diagnostics v_company_rows = row_count;

  if v_company_rows <> 1 then
    raise exception 'company_not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'success', true,
    'companyId', p_company_id,
    'deletedRelatedRecords', v_total,
    'deletedLinkedOsgbCompanies', v_linked_osgb_rows
  );
end;
$$;

revoke all on function public.purge_company_records_internal(uuid) from public, anon, authenticated;

create or replace function public.hard_delete_company(p_company_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_company public.companies%rowtype;
begin
  if v_user is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  select * into v_company
  from public.companies
  where id = p_company_id
  for update;

  if v_company.id is null then
    raise exception 'company_not_found' using errcode = 'P0002';
  end if;

  if not (
    v_company.user_id = v_user
    or (
      v_company.organization_id is not null
      and public.is_organization_admin(v_company.organization_id)
    )
  ) then
    raise exception 'company_delete_forbidden' using errcode = '42501';
  end if;

  return public.purge_company_records_internal(p_company_id);
end;
$$;

revoke all on function public.hard_delete_company(uuid) from public, anon;
grant execute on function public.hard_delete_company(uuid) to authenticated;

create or replace function public.purge_inactive_companies()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_company record;
  v_count integer := 0;
  v_related integer := 0;
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  for v_company in
    select c.id
    from public.companies c
    where coalesce(c.is_active, true) = false
      and (
        c.user_id = v_user
        or (
          c.organization_id is not null
          and public.is_organization_admin(c.organization_id)
        )
      )
    order by c.created_at
    for update
  loop
    v_result := public.purge_company_records_internal(v_company.id);
    v_count := v_count + 1;
    v_related := v_related + coalesce((v_result ->> 'deletedRelatedRecords')::integer, 0);
  end loop;

  return jsonb_build_object(
    'success', true,
    'deletedCompanies', v_count,
    'deletedRelatedRecords', v_related
  );
end;
$$;

revoke all on function public.purge_inactive_companies() from public, anon;
grant execute on function public.purge_inactive_companies() to authenticated;

create or replace function public.hard_delete_isgkatip_company(p_company_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_company public.isgkatip_companies%rowtype;
  v_table text;
  v_rows integer := 0;
  v_total integer := 0;
begin
  if v_user is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  select * into v_company
  from public.isgkatip_companies
  where id = p_company_id
  for update;

  if v_company.id is null then
    raise exception 'company_not_found' using errcode = 'P0002';
  end if;

  if not (
    public.is_organization_admin(v_company.org_id)
    or public.is_osgb_org_role(v_company.org_id, array['owner', 'admin', 'operations_manager'])
  ) then
    raise exception 'company_delete_forbidden' using errcode = '42501';
  end if;

  -- These legacy relations use SET NULL. Delete them first so a removed OSGB
  -- customer cannot remain visible as an orphaned operational record.
  foreach v_table in array array[
    'incident_reports',
    'periodic_controls',
    'osgb_fixed_expenses'
  ] loop
    if to_regclass('public.' || v_table) is not null
       and exists (
         select 1 from information_schema.columns
         where table_schema = 'public'
           and table_name = v_table
           and column_name = 'company_id'
       ) then
      execute format('delete from public.%I where company_id = $1', v_table)
        using p_company_id;
      get diagnostics v_rows = row_count;
      v_total := v_total + v_rows;
    end if;
  end loop;

  delete from public.isgkatip_companies where id = p_company_id;

  if to_regclass('public.isgkatip_deleted_companies') is not null
     and exists (
       select 1 from information_schema.columns
       where table_schema = 'public'
         and table_name = 'isgkatip_deleted_companies'
         and column_name = 'original_company_id'
     ) then
    execute 'delete from public.isgkatip_deleted_companies where original_company_id = $1'
      using p_company_id;
  end if;

  return jsonb_build_object(
    'success', true,
    'companyId', p_company_id,
    'deletedRelatedRecords', v_total
  );
end;
$$;

revoke all on function public.hard_delete_isgkatip_company(uuid) from public, anon;
grant execute on function public.hard_delete_isgkatip_company(uuid) to authenticated;

commit;
