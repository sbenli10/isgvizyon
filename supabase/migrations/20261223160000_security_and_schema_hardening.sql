-- Idempotent security and schema hardening after the post-PR #15 production audit.
-- Safe to re-run in the Supabase SQL editor. Existing clients keep working while
-- this migration is applied: password hashing accepts leftover plaintext writes,
-- portal login falls back to password_plain until hashes exist, and missing
-- tables/columns are created only when absent.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public._hardening_table_exists(p_table text)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = p_table
  );
$$;

create or replace function public._hardening_column_exists(p_table text, p_column text)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = p_table
      and column_name = p_column
  );
$$;

create or replace function public._hardening_add_index(p_table text, p_column text)
returns void
language plpgsql
as $$
declare
  v_index text;
begin
  if not public._hardening_table_exists(p_table) then
    return;
  end if;
  if not public._hardening_column_exists(p_table, p_column) then
    return;
  end if;
  v_index := format('idx_%s_%s', p_table, p_column);
  execute format(
    'create index if not exists %I on public.%I (%I)',
    v_index,
    p_table,
    p_column
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 1) Company portal passwords: hash, migrate, lock out brute force, reuse token
-- ---------------------------------------------------------------------------

alter table if exists public.osgb_company_portal_accounts
  add column if not exists password_hash text,
  add column if not exists password_plain text,
  add column if not exists failed_login_count integer not null default 0,
  add column if not exists locked_until timestamptz;

create table if not exists public.osgb_company_portal_login_attempts (
  username_normalized text primary key,
  failed_count integer not null default 0,
  locked_until timestamptz,
  last_attempt_at timestamptz not null default now()
);

alter table public.osgb_company_portal_login_attempts enable row level security;

create or replace function public.hash_osgb_portal_password(p_password text)
returns text
language plpgsql
immutable
set search_path = public, extensions
as $$
begin
  if p_password is null or length(trim(p_password)) = 0 then
    return null;
  end if;
  return crypt(p_password, gen_salt('bf'));
end;
$$;

create or replace function public.trg_hash_osgb_company_portal_password()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if new.password_plain is not null and length(trim(new.password_plain)) > 0 then
    new.password_hash := public.hash_osgb_portal_password(new.password_plain);
    new.password_plain := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_hash_osgb_company_portal_password on public.osgb_company_portal_accounts;
create trigger trg_hash_osgb_company_portal_password
before insert or update on public.osgb_company_portal_accounts
for each row
execute function public.trg_hash_osgb_company_portal_password();

update public.osgb_company_portal_accounts
set password_hash = public.hash_osgb_portal_password(password_plain),
    password_plain = null,
    updated_at = now()
where password_plain is not null
  and length(trim(password_plain)) > 0
  and (password_hash is null or length(trim(password_hash)) = 0);

update public.osgb_company_portal_accounts
set password_plain = null
where password_plain is not null;

create or replace function public.create_osgb_company_portal_account(
  p_organization_id uuid,
  p_company_id uuid,
  p_username text,
  p_password text,
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_row public.osgb_company_portal_accounts%rowtype;
begin
  if v_user_id is null then
    raise exception 'Oturum gerekli.';
  end if;
  if p_password is null or length(trim(p_password)) < 6 then
    raise exception 'Portal şifresi en az 6 karakter olmalıdır.';
  end if;
  if not public.is_osgb_org_member(p_organization_id) then
    raise exception 'Bu organizasyon için portal hesabı oluşturma yetkiniz yok.';
  end if;

  insert into public.osgb_company_portal_accounts (
    user_id, organization_id, company_id, username, password_hash, password_plain, is_active
  )
  values (
    v_user_id,
    p_organization_id,
    p_company_id,
    trim(p_username),
    public.hash_osgb_portal_password(p_password),
    null,
    coalesce(p_is_active, true)
  )
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'user_id', v_row.user_id,
    'organization_id', v_row.organization_id,
    'company_id', v_row.company_id,
    'username', v_row.username,
    'is_active', v_row.is_active,
    'last_login_at', v_row.last_login_at,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
end;
$$;

create or replace function public.set_osgb_company_portal_password(
  p_account_id uuid,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.osgb_company_portal_accounts%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Oturum gerekli.';
  end if;
  if p_password is null or length(trim(p_password)) < 6 then
    raise exception 'Portal şifresi en az 6 karakter olmalıdır.';
  end if;

  update public.osgb_company_portal_accounts account
  set password_hash = public.hash_osgb_portal_password(p_password),
      password_plain = null,
      failed_login_count = 0,
      locked_until = null,
      updated_at = now()
  where account.id = p_account_id
    and (
      account.user_id = auth.uid()
      or public.is_osgb_org_role(account.organization_id, array['owner', 'admin', 'operations_manager'])
    )
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Portal hesabı bulunamadı veya yetkiniz yok.';
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'user_id', v_row.user_id,
    'organization_id', v_row.organization_id,
    'company_id', v_row.company_id,
    'username', v_row.username,
    'is_active', v_row.is_active,
    'last_login_at', v_row.last_login_at,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
end;
$$;

create or replace function public.authenticate_osgb_company_portal_account(
  p_username text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_account record;
  v_link record;
  v_token text;
  v_username text := lower(trim(coalesce(p_username, '')));
  v_attempt public.osgb_company_portal_login_attempts%rowtype;
  v_password_ok boolean := false;
  v_max_failures integer := 5;
  v_lock_minutes integer := 15;
begin
  if v_username = '' or coalesce(p_password, '') = '' then
    return jsonb_build_object(
      'ok', false,
      'code', 'invalid_credentials',
      'message', 'Firma giriş bilgileri doğrulanamadı veya hesap pasif.'
    );
  end if;

  select * into v_attempt
  from public.osgb_company_portal_login_attempts
  where username_normalized = v_username;

  if found and v_attempt.locked_until is not null and v_attempt.locked_until > now() then
    return jsonb_build_object(
      'ok', false,
      'code', 'locked',
      'message', 'Çok fazla başarısız deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.'
    );
  end if;

  select
    account.id,
    account.user_id,
    account.organization_id,
    account.company_id,
    account.username,
    account.password_hash,
    account.password_plain,
    account.failed_login_count,
    account.locked_until
  into v_account
  from public.osgb_company_portal_accounts account
  join public.isgkatip_companies company on company.id = account.company_id
  where lower(account.username) = v_username
    and account.is_active = true
    and coalesce(company.is_deleted, false) = false
    and coalesce(company.is_osgb_managed, false) = true
  order by account.updated_at desc
  limit 1;

  if found and v_account.locked_until is not null and v_account.locked_until > now() then
    return jsonb_build_object(
      'ok', false,
      'code', 'locked',
      'message', 'Çok fazla başarısız deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.'
    );
  end if;

  if found then
    if v_account.password_hash is not null and length(trim(v_account.password_hash)) > 0 then
      v_password_ok := (v_account.password_hash = crypt(p_password, v_account.password_hash));
    elsif v_account.password_plain is not null then
      -- Temporary fallback while the hash migration is still rolling out.
      v_password_ok := (v_account.password_plain = p_password);
      if v_password_ok then
        update public.osgb_company_portal_accounts
        set password_hash = public.hash_osgb_portal_password(p_password),
            password_plain = null
        where id = v_account.id;
      end if;
    end if;
  end if;

  if not found or not v_password_ok then
    insert into public.osgb_company_portal_login_attempts (username_normalized, failed_count, last_attempt_at, locked_until)
    values (
      v_username,
      1,
      now(),
      null
    )
    on conflict (username_normalized) do update
    set failed_count = public.osgb_company_portal_login_attempts.failed_count + 1,
        last_attempt_at = now(),
        locked_until = case
          when public.osgb_company_portal_login_attempts.failed_count + 1 >= v_max_failures
            then now() + make_interval(mins => v_lock_minutes)
          else public.osgb_company_portal_login_attempts.locked_until
        end;

    if v_account.id is not null then
      update public.osgb_company_portal_accounts
      set failed_login_count = coalesce(failed_login_count, 0) + 1,
          locked_until = case
            when coalesce(failed_login_count, 0) + 1 >= v_max_failures
              then now() + make_interval(mins => v_lock_minutes)
            else locked_until
          end
      where id = v_account.id;
    end if;

    return jsonb_build_object(
      'ok', false,
      'code', 'invalid_credentials',
      'message', 'Firma giriş bilgileri doğrulanamadı veya hesap pasif.'
    );
  end if;

  delete from public.osgb_company_portal_login_attempts
  where username_normalized = v_username;

  select *
  into v_link
  from public.osgb_client_portal_links link
  where link.organization_id = v_account.organization_id
    and link.company_id = v_account.company_id
    and link.portal_status = 'active'
    and (link.expires_at is null or link.expires_at > now())
  order by link.created_at desc
  limit 1;

  if found and v_link.access_token is not null and length(trim(v_link.access_token)) > 0 then
    v_token := v_link.access_token;
  else
    v_token := replace(gen_random_uuid()::text, '-', '');
    insert into public.osgb_client_portal_links (
      organization_id,
      company_id,
      access_token,
      portal_status,
      created_by
    )
    values (
      v_account.organization_id,
      v_account.company_id,
      v_token,
      'active',
      v_account.user_id
    );
  end if;

  update public.osgb_company_portal_accounts
  set last_login_at = now(),
      failed_login_count = 0,
      locked_until = null,
      updated_at = now()
  where id = v_account.id;

  return jsonb_build_object(
    'ok', true,
    'access_token', v_token,
    'portal_path', '/portal/company/' || v_token
  );
end;
$$;

revoke all on function public.authenticate_osgb_company_portal_account(text, text) from public;
grant execute on function public.authenticate_osgb_company_portal_account(text, text) to anon;
grant execute on function public.authenticate_osgb_company_portal_account(text, text) to authenticated;

revoke all on function public.create_osgb_company_portal_account(uuid, uuid, text, text, boolean) from public;
grant execute on function public.create_osgb_company_portal_account(uuid, uuid, text, text, boolean) to authenticated;

revoke all on function public.set_osgb_company_portal_password(uuid, text) from public;
grant execute on function public.set_osgb_company_portal_password(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) profiles privilege escalation guard
-- ---------------------------------------------------------------------------

create or replace function public.protect_profile_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := coalesce(auth.role(), '');
  v_is_admin boolean := false;
begin
  if v_role = 'service_role' then
    return new;
  end if;

  begin
    v_is_admin := public.is_platform_admin();
  exception when others then
    v_is_admin := false;
  end;

  if v_is_admin then
    return new;
  end if;

  if new.is_platform_admin is distinct from old.is_platform_admin then
    raise exception 'is_platform_admin alanı yalnızca platform yöneticisi tarafından değiştirilebilir.';
  end if;

  if new.role is distinct from old.role
     and lower(coalesce(new.role, '')) in ('owner', 'admin', 'platform_admin') then
    raise exception 'Yetki rolü bu hesap tarafından yükseltilemez.';
  end if;

  if new.subscription_plan is distinct from old.subscription_plan
     or new.subscription_status is distinct from old.subscription_status
     or new.subscription_started_at is distinct from old.subscription_started_at
     or new.subscription_expires_at is distinct from old.subscription_expires_at
     or new.trial_ends_at is distinct from old.trial_ends_at then
    raise exception 'Abonelik alanları yalnızca faturalama veya platform yöneticisi tarafından değiştirilebilir.';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile_sensitive_fields on public.profiles;
create trigger protect_profile_sensitive_fields
before update on public.profiles
for each row
execute function public.protect_profile_sensitive_fields();

-- ---------------------------------------------------------------------------
-- 3) assignment_letters ownership + RLS
-- ---------------------------------------------------------------------------

alter table if exists public.assignment_letters
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists organization_id uuid;

do $$
begin
  if public._hardening_table_exists('assignment_letters')
     and public._hardening_table_exists('companies') then
    update public.assignment_letters letter
    set user_id = coalesce(letter.user_id, company.user_id),
        organization_id = coalesce(
          letter.organization_id,
          case
            when public._hardening_column_exists('companies', 'organization_id') then company.organization_id
            else null
          end
        )
    from public.companies company
    where letter.company_id = company.id
      and (letter.user_id is null or letter.organization_id is null);
  end if;
end;
$$;

alter table if exists public.assignment_letters enable row level security;

drop policy if exists "Users can view own assignment letters" on public.assignment_letters;
create policy "Users can view own assignment letters"
on public.assignment_letters
for select
to authenticated
using (
  user_id = auth.uid()
  or (
    organization_id is not null
    and public.is_osgb_org_member(organization_id)
  )
  or exists (
    select 1
    from public.companies company
    where company.id = assignment_letters.company_id
      and (
        company.user_id = auth.uid()
        or (
          company.organization_id is not null
          and public.is_osgb_org_member(company.organization_id)
        )
      )
  )
);

drop policy if exists "Users can insert own assignment letters" on public.assignment_letters;
create policy "Users can insert own assignment letters"
on public.assignment_letters
for insert
to authenticated
with check (
  user_id = auth.uid()
  or user_id is null
);

drop policy if exists "Users can update own assignment letters" on public.assignment_letters;
create policy "Users can update own assignment letters"
on public.assignment_letters
for update
to authenticated
using (
  user_id = auth.uid()
  or (
    organization_id is not null
    and public.is_osgb_org_member(organization_id)
  )
)
with check (
  user_id = auth.uid()
  or user_id is null
  or (
    organization_id is not null
    and public.is_osgb_org_member(organization_id)
  )
);

drop policy if exists "Users can delete own assignment letters" on public.assignment_letters;
create policy "Users can delete own assignment letters"
on public.assignment_letters
for delete
to authenticated
using (
  user_id = auth.uid()
  or (
    organization_id is not null
    and public.is_osgb_org_member(organization_id)
  )
);

-- ---------------------------------------------------------------------------
-- 4) ai_function_logs RLS
-- ---------------------------------------------------------------------------

alter table if exists public.ai_function_logs
  add column if not exists user_id uuid;

alter table if exists public.ai_function_logs enable row level security;

drop policy if exists "Authenticated users can view ai function logs" on public.ai_function_logs;
drop policy if exists "Users and platform admins can view ai function logs" on public.ai_function_logs;
create policy "Users and platform admins can view ai function logs"
on public.ai_function_logs
for select
to authenticated
using (
  public.is_platform_admin()
  or (user_id is not null and user_id = auth.uid())
);

-- ---------------------------------------------------------------------------
-- 5) company-logos storage policies
-- ---------------------------------------------------------------------------

drop policy if exists "Authenticated users can view company logos" on storage.objects;
drop policy if exists "Authenticated users can upload company logos" on storage.objects;
drop policy if exists "Authenticated users can update company logos" on storage.objects;
drop policy if exists "Authenticated users can delete company logos" on storage.objects;
drop policy if exists "Users can view own or org company logos" on storage.objects;
drop policy if exists "Users can upload own company logos" on storage.objects;
drop policy if exists "Users can update own company logos" on storage.objects;
drop policy if exists "Users can delete own company logos" on storage.objects;

create policy "Users can view own or org company logos"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'company-logos'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1
      from public.profiles viewer
      join public.profiles owner_profile on owner_profile.id::text = (storage.foldername(name))[1]
      where viewer.id = auth.uid()
        and viewer.organization_id is not null
        and viewer.organization_id = owner_profile.organization_id
    )
  )
);

create policy "Users can upload own company logos"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users can update own company logos"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users can delete own company logos"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- ---------------------------------------------------------------------------
-- 6) ppe_zimmet_records
-- ---------------------------------------------------------------------------

create table if not exists public.ppe_zimmet_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  organization_id uuid null references public.organizations(id) on delete set null,
  company_id uuid null,
  company_name text not null default '',
  form_no text not null default '',
  delivery_date date null,
  periodic_control_date date null,
  employees jsonb not null default '[]'::jsonb,
  ppe_items jsonb not null default '[]'::jsonb,
  delivered_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.ppe_zimmet_records
  add column if not exists user_id uuid,
  add column if not exists organization_id uuid,
  add column if not exists company_id uuid,
  add column if not exists company_name text,
  add column if not exists form_no text,
  add column if not exists delivery_date date,
  add column if not exists periodic_control_date date,
  add column if not exists employees jsonb,
  add column if not exists ppe_items jsonb,
  add column if not exists delivered_by text,
  add column if not exists created_at timestamptz,
  add column if not exists updated_at timestamptz;

create index if not exists idx_ppe_zimmet_records_user_updated
  on public.ppe_zimmet_records(user_id, updated_at desc);
create index if not exists idx_ppe_zimmet_records_company
  on public.ppe_zimmet_records(company_id, updated_at desc);
create index if not exists idx_ppe_zimmet_records_org
  on public.ppe_zimmet_records(organization_id, updated_at desc);

alter table public.ppe_zimmet_records enable row level security;

drop policy if exists "Users can view PPE zimmet records" on public.ppe_zimmet_records;
create policy "Users can view PPE zimmet records"
on public.ppe_zimmet_records
for select
to authenticated
using (
  user_id = auth.uid()
  or (
    organization_id is not null
    and public.is_osgb_org_member(organization_id)
  )
);

drop policy if exists "Users can insert PPE zimmet records" on public.ppe_zimmet_records;
create policy "Users can insert PPE zimmet records"
on public.ppe_zimmet_records
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "Users can update PPE zimmet records" on public.ppe_zimmet_records;
create policy "Users can update PPE zimmet records"
on public.ppe_zimmet_records
for update
to authenticated
using (
  user_id = auth.uid()
  or (
    organization_id is not null
    and public.is_osgb_org_member(organization_id)
  )
)
with check (user_id = auth.uid());

drop policy if exists "Users can delete PPE zimmet records" on public.ppe_zimmet_records;
create policy "Users can delete PPE zimmet records"
on public.ppe_zimmet_records
for delete
to authenticated
using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 7) Missing indexes on active filter columns
-- ---------------------------------------------------------------------------

select public._hardening_add_index(tbl, col)
from (
  values
    ('assignment_letters', 'user_id'),
    ('assignment_letters', 'organization_id'),
    ('assignment_letters', 'company_id'),
    ('ai_function_logs', 'user_id'),
    ('findings', 'user_id'),
    ('findings', 'inspection_id'),
    ('hazard_analyses', 'user_id'),
    ('hazard_analyses', 'company_id'),
    ('blueprint_analyses', 'user_id'),
    ('blueprint_analyses', 'company_id'),
    ('billing_history', 'user_id'),
    ('billing_history', 'organization_id'),
    ('inspections', 'user_id'),
    ('inspections', 'company_id'),
    ('inspections', 'organization_id'),
    ('reports', 'user_id'),
    ('reports', 'company_id'),
    ('capa_records', 'user_id'),
    ('capa_records', 'company_id'),
    ('capa_records', 'organization_id'),
    ('employees', 'user_id'),
    ('employees', 'company_id'),
    ('employees', 'organization_id'),
    ('companies', 'user_id'),
    ('companies', 'organization_id'),
    ('company_visits', 'user_id'),
    ('company_visits', 'company_id'),
    ('company_documents', 'user_id'),
    ('company_documents', 'company_id'),
    ('trainings', 'user_id'),
    ('saved_risk_items', 'user_id'),
    ('saved_risk_items', 'company_id'),
    ('health_surveillance_records', 'user_id'),
    ('health_surveillance_records', 'company_id'),
    ('health_surveillance_records', 'employee_id'),
    ('ppe_zimmet_records', 'user_id'),
    ('ppe_zimmet_records', 'company_id'),
    ('ppe_zimmet_records', 'organization_id'),
    ('osgb_company_portal_accounts', 'user_id'),
    ('osgb_company_portal_accounts', 'company_id'),
    ('osgb_company_portal_accounts', 'organization_id'),
    ('isgkatip_companies', 'org_id'),
    ('osgb_company_employees', 'organization_id'),
    ('osgb_company_employees', 'company_id'),
    ('osgb_assignments', 'user_id'),
    ('osgb_assignments', 'company_id')
) as t(tbl, col);

drop function if exists public._hardening_add_index(text, text);
drop function if exists public._hardening_column_exists(text, text);
drop function if exists public._hardening_table_exists(text);

notify pgrst, 'reload schema';
