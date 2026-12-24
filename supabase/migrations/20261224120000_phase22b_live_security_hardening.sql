-- Phase 2.2b live Security Advisor hardening.
-- Idempotent. DO NOT apply to the live database until the owner explicitly approves.
-- This file does not delete notification rows. Use docs/sql/cleanup_notifications_batched.sql
-- after this migration if historical cleanup is approved.

-- ---------------------------------------------------------------------------
-- 1) Notification bloat prevention
-- Live cron generate_all_notifications() re-inserts reminder rows. The generator
-- bodies are not in this repository, so a BEFORE INSERT trigger is the safety net.
-- ---------------------------------------------------------------------------

create or replace function public.prevent_duplicate_notifications()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_key text;
begin
  if new.user_id is null then
    return new;
  end if;

  v_key := coalesce(
    nullif(new.metadata ->> 'eventKey', ''),
    nullif(new.metadata ->> 'dedupeKey', ''),
    concat_ws(
      ':',
      new.user_id::text,
      coalesce(new.type, ''),
      coalesce(new.category, ''),
      coalesce(new.related_table, ''),
      coalesce(new.related_id::text, ''),
      coalesce(new.title, ''),
      to_char(timezone('Europe/Istanbul', coalesce(new.created_at, now())), 'YYYY-MM-DD')
    )
  );

  new.metadata := coalesce(new.metadata, '{}'::jsonb) || jsonb_build_object('dedupeKey', v_key);

  if new.expires_at is null then
    new.expires_at := coalesce(new.created_at, now()) + interval '30 days';
  end if;

  if exists (
    select 1
    from public.notifications existing
    where existing.user_id = new.user_id
      and existing.metadata ->> 'dedupeKey' = v_key
      and existing.created_at > now() - interval '7 days'
  ) then
    return null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_duplicate_notifications on public.notifications;
create trigger trg_prevent_duplicate_notifications
before insert on public.notifications
for each row
execute function public.prevent_duplicate_notifications();

create index if not exists idx_notifications_user_dedupe_created
  on public.notifications (user_id, ((metadata ->> 'dedupeKey')), created_at desc);

create or replace function public.cleanup_notifications_batch(p_limit integer default 5000)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 5000), 10000));
  v_deleted integer := 0;
begin
  with doomed as (
    select id
    from public.notifications
    where created_at < now() - interval '90 days'
       or (coalesce(is_read, false) = true and created_at < now() - interval '30 days')
       or (expires_at is not null and expires_at < now())
    order by created_at
    limit v_limit
  )
  delete from public.notifications n
  using doomed
  where n.id = doomed.id;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.cleanup_notifications_batch(integer) from public, anon, authenticated;
grant execute on function public.cleanup_notifications_batch(integer) to service_role;

-- ---------------------------------------------------------------------------
-- 2) Security definer views -> security invoker
-- Underlying tables already have RLS. App callers use RPCs or authenticated reads.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'v_plan_feature_access_matrix' and c.relkind = 'v'
  ) then
    execute 'alter view public.v_plan_feature_access_matrix set (security_invoker = true)';
  end if;

  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'organization_invitations' and c.relkind = 'v'
  ) then
    execute 'alter view public.organization_invitations set (security_invoker = true)';
  end if;

  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'join_requests' and c.relkind = 'v'
  ) then
    execute 'alter view public.join_requests set (security_invoker = true)';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3) Lock search_path on the 12 advisor functions
-- ---------------------------------------------------------------------------

do $$
declare
  rec record;
begin
  for rec in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'set_training_attendance_updated_at',
        'set_suggestion_ledger_updated_at',
        'set_orientation_training_updated_at',
        'set_emergency_drill_report_updated_at',
        'set_disciplinary_notice_updated_at',
        'set_incident_investigation_reports_updated_at',
        'set_work_permit_records_updated_at',
        'set_ek2_medical_exam_records_updated_at',
        'set_myk_mandatory_qualifications_updated_at',
        'set_isg_job_board_updated_at',
        'smartkobi_set_updated_at',
        'set_training_question_sets_updated_at'
      ])
  loop
    execute format('alter function %s set search_path = public, pg_temp', rec.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4) Revoke anon EXECUTE except two unauthenticated portal flows
-- Kept anon exceptions:
--   authenticate_osgb_company_portal_account  -- /firma-girisi login
--   get_osgb_client_portal_snapshot           -- tokenized client portal
-- ---------------------------------------------------------------------------

do $$
declare
  rec record;
begin
  for rec in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'attach_manual_payment_receipt',
        'bootstrap_signup_individual_profile',
        'check_user_feature_limit',
        'count_plan_feature_records_for_org',
        'create_manual_bank_transfer_payment_request',
        'create_osgb_company_portal_account',
        'enforce_organization_member_seat_limit',
        'enforce_plan_limit_on_insert',
        'expire_personal_trial_profiles',
        'generate_manual_payment_reference',
        'get_active_billing_provider_settings',
        'get_active_workspace_id',
        'get_my_manual_payment_requests',
        'get_org_effective_plan',
        'get_org_external_member_limit',
        'get_platform_admin_manual_payment_requests',
        'get_platform_admin_payment_events',
        'get_platform_admin_plan_features',
        'get_platform_admin_plan_prices',
        'get_platform_admin_security_state',
        'get_public_bank_transfer_settings',
        'guard_osgb_manual_payment_request',
        'guard_osgb_subscription_activation',
        'install_plan_limit_insert_trigger',
        'is_active_workspace_member',
        'is_platform_admin',
        'leave_current_organization',
        'list_my_workspaces',
        'list_organization_members',
        'log_platform_admin_action',
        'remove_organization_member',
        'resolve_feature_limit_org_id',
        'review_manual_payment_request',
        'set_company_workspace_scope',
        'set_osgb_company_portal_password',
        'set_profile_workspace',
        'start_my_personal_premium_trial',
        'start_osgb_demo_subscription',
        'switch_workspace',
        'trg_hash_osgb_company_portal_password',
        'update_platform_admin_bank_transfer_settings',
        'update_platform_admin_plan_features',
        'update_platform_admin_plan_price',
        'update_platform_admin_security_settings',
        'verify_platform_admin_guard'
      ])
  loop
    execute format('revoke execute on function %s from public, anon', rec.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 5) Revoke authenticated EXECUTE on trigger/internal/cron helpers
-- User-facing RPCs stay executable by authenticated because the app and mobile
-- clients call them, and the function bodies check auth.uid(), membership, or
-- is_platform_admin(). RLS helper functions also stay executable because
-- policies invoke them.
-- ---------------------------------------------------------------------------

do $$
declare
  rec record;
begin
  for rec in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'enforce_organization_member_seat_limit',
        'enforce_plan_limit_on_insert',
        'expire_personal_trial_profiles',
        'generate_manual_payment_reference',
        'guard_osgb_manual_payment_request',
        'guard_osgb_subscription_activation',
        'install_plan_limit_insert_trigger',
        'resolve_feature_limit_org_id',
        'set_company_workspace_scope',
        'trg_hash_osgb_company_portal_password',
        'count_plan_feature_records_for_org',
        'check_user_feature_limit',
        'set_profile_workspace',
        'mobile_incident_notify',
        'mobile_incident_mutation_once',
        'generate_all_notifications',
        'generate_risk_notifications',
        'generate_finding_notifications',
        'generate_new_employee_notifications',
        'generate_plan_review_notifications',
        'cleanup_notifications_batch'
      ])
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', rec.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6) Exact live storage policy cleanup
-- ---------------------------------------------------------------------------

drop policy if exists "Kullanıcılar dosya yükleyebilir" on storage.objects;
drop policy if exists "Kullanıcılar dosyaları görebilir" on storage.objects;
drop policy if exists "Kullanıcılar kendi dosyalarını silebilir" on storage.objects;
drop policy if exists "OSGB archive authenticated read" on storage.objects;
drop policy if exists "OSGB archive authenticated upload" on storage.objects;
drop policy if exists "OSGB archive authenticated update" on storage.objects;
drop policy if exists "OSGB archive authenticated delete" on storage.objects;
drop policy if exists "Reports bucket authenticated read" on storage.objects;
drop policy if exists "Reports bucket authenticated upload" on storage.objects;
drop policy if exists "Reports bucket authenticated update" on storage.objects;
drop policy if exists "Reports bucket authenticated delete" on storage.objects;
drop policy if exists "Authenticated users can read certificate files" on storage.objects;
drop policy if exists "Authenticated users can upload certificate files" on storage.objects;
drop policy if exists "Authenticated users can update certificate files" on storage.objects;
drop policy if exists "Authenticated users can delete certificate files" on storage.objects;

-- Safety Library root files stay readable to signed-in users, but writes/deletes
-- are limited to the uploader. Archive prefixes stay org/company scoped.
drop policy if exists "Safety library authenticated read root" on storage.objects;
drop policy if exists "Safety library owner insert root" on storage.objects;
drop policy if exists "Safety library owner update root" on storage.objects;
drop policy if exists "Safety library owner delete root" on storage.objects;

create policy "Safety library authenticated read root"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'safety_documents'
  and coalesce((storage.foldername(name))[1], '') not in ('osgb-archive', 'firma-arsivi')
);

create policy "Safety library owner insert root"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'safety_documents'
  and coalesce((storage.foldername(name))[1], '') not in ('osgb-archive', 'firma-arsivi')
  and (owner is null or owner = auth.uid())
);

create policy "Safety library owner update root"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'safety_documents'
  and coalesce((storage.foldername(name))[1], '') not in ('osgb-archive', 'firma-arsivi')
  and owner = auth.uid()
)
with check (
  bucket_id = 'safety_documents'
  and coalesce((storage.foldername(name))[1], '') not in ('osgb-archive', 'firma-arsivi')
  and owner = auth.uid()
);

create policy "Safety library owner delete root"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'safety_documents'
  and coalesce((storage.foldername(name))[1], '') not in ('osgb-archive', 'firma-arsivi')
  and owner = auth.uid()
);

-- Recreate scoped replacements so Phase 2.2b remains safe even if
-- 20261223190000 has not been applied yet.

create or replace function public.can_access_certificate_storage_object(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and (
      (storage.foldername(p_name))[1] = auth.uid()::text
      or (
        (storage.foldername(p_name))[1] = 'logos'
        and (storage.foldername(p_name))[2] = auth.uid()::text
      )
      or exists (
        select 1
        from public.certificates c
        where c.created_by = auth.uid()
          and (
            c.logo_url = p_name
            or right(coalesce(c.logo_url, ''), length(p_name) + 1) = '/' || p_name
            or position(p_name in coalesce(c.logo_url, '')) > 0
          )
      )
      or exists (
        select 1
        from public.certificate_participants p
        join public.certificates c on c.id = p.certificate_id
        where c.created_by = auth.uid()
          and p.pdf_path = p_name
      )
      or exists (
        select 1
        from public.certificate_jobs j
        join public.certificates c on c.id = j.certificate_id
        where c.created_by = auth.uid()
          and j.zip_path = p_name
      )
      or (
        (storage.foldername(p_name))[1] in ('pdf', 'archives')
        and exists (
          select 1
          from public.certificates c
          where c.created_by = auth.uid()
            and c.id::text = (storage.foldername(p_name))[2]
        )
      )
      or exists (
        select 1
        from public.companies company
        where (
          company.logo_url = p_name
          or position(p_name in coalesce(company.logo_url, '')) > 0
        )
        and (
          company.user_id = auth.uid()
          or (
            company.organization_id is not null
            and public.is_active_workspace_member(company.organization_id)
          )
        )
      )
    );
$$;

revoke all on function public.can_access_certificate_storage_object(text) from public;
grant execute on function public.can_access_certificate_storage_object(text) to authenticated;

drop policy if exists "Authenticated users can read certificate files" on storage.objects;
drop policy if exists "Authenticated users can upload certificate files" on storage.objects;
drop policy if exists "Authenticated users can update certificate files" on storage.objects;
drop policy if exists "Authenticated users can delete certificate files" on storage.objects;
drop policy if exists "Users can read own certificate files" on storage.objects;
drop policy if exists "Users can upload own certificate files" on storage.objects;
drop policy if exists "Users can update own certificate files" on storage.objects;
drop policy if exists "Users can delete own certificate files" on storage.objects;

create policy "Users can read own certificate files"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'certificate-files'
  and public.can_access_certificate_storage_object(name)
);

create policy "Users can upload own certificate files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'certificate-files'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or (
      (storage.foldername(name))[1] = 'logos'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

create policy "Users can update own certificate files"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'certificate-files'
  and public.can_access_certificate_storage_object(name)
)
with check (
  bucket_id = 'certificate-files'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or (
      (storage.foldername(name))[1] = 'logos'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
    or public.can_access_certificate_storage_object(name)
  )
);

create policy "Users can delete own certificate files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'certificate-files'
  and public.can_access_certificate_storage_object(name)
);

drop policy if exists "Authenticated users can read MYK sync logs" on public.myk_sync_logs;
drop policy if exists "Platform admins can read MYK sync logs" on public.myk_sync_logs;
create policy "Platform admins can read MYK sync logs"
on public.myk_sync_logs
for select
to authenticated
using (public.is_platform_admin());

-- Reports bucket: later migration added bucket-wide authenticated policies that
-- OR with the older owner-folder policies and leak every report file.
drop policy if exists "Reports bucket authenticated read" on storage.objects;
drop policy if exists "Reports bucket authenticated upload" on storage.objects;
drop policy if exists "Reports bucket authenticated update" on storage.objects;
drop policy if exists "Reports bucket authenticated delete" on storage.objects;
drop policy if exists "Reports own files read" on storage.objects;
drop policy if exists "Reports own files upload" on storage.objects;
drop policy if exists "Reports own files update" on storage.objects;
drop policy if exists "Reports own files delete" on storage.objects;

create policy "Reports own files read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
);

create policy "Reports own files upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
);

create policy "Reports own files update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
)
with check (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
);

create policy "Reports own files delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
);

-- OSGB archive objects were readable/writable by any authenticated user.
drop policy if exists "OSGB archive authenticated read" on storage.objects;
drop policy if exists "OSGB archive authenticated upload" on storage.objects;
drop policy if exists "OSGB archive authenticated update" on storage.objects;
drop policy if exists "OSGB archive authenticated delete" on storage.objects;
drop policy if exists "OSGB archive org scoped read" on storage.objects;
drop policy if exists "OSGB archive org scoped upload" on storage.objects;
drop policy if exists "OSGB archive org scoped update" on storage.objects;
drop policy if exists "OSGB archive org scoped delete" on storage.objects;

create policy "OSGB archive org scoped read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
);

create policy "OSGB archive org scoped upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
);

create policy "OSGB archive org scoped update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
)
with check (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
);

create policy "OSGB archive org scoped delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
);

drop policy if exists "Company archive scoped read" on storage.objects;
drop policy if exists "Company archive scoped upload" on storage.objects;
drop policy if exists "Company archive scoped update" on storage.objects;
drop policy if exists "Company archive scoped delete" on storage.objects;

create policy "Company archive scoped read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
);

create policy "Company archive scoped upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
);

create policy "Company archive scoped update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
)
with check (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
);

create policy "Company archive scoped delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
);

