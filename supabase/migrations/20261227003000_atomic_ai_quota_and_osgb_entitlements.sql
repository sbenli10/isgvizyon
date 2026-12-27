-- Faz 2.2: Atomik AI kota rezervasyonu (reserve/commit/refund), idempotency,
-- süre dolmuş abonelik engeli ve DB seviyesinde OSGB abonelik/demo zorunluluğu.
--
-- Bağımlılıklar:
--   - 20260412103000_harden_subscription_billing.sql
--   - 20260509150000_workspace_membership_architecture.sql
--   - 20260605100000_add_user_demo_subscriptions.sql
--   - 20260605103000_harden_osgb_demo_paid_subscription_check.sql
--   - 20260815120000_enforce_plan_feature_limits.sql
--   - 20261226160000_restore_authenticated_feature_limits.sql
--   - 20261227001000_harden_profiles_and_sensitive_rpcs.sql
--   - 20261227002000_harden_osgb_archive_and_portal_storage_rls.sql

-- 1) İdempotent AI kota rezervasyon defteri
--    Kullanıcı kotası (feature_usage + reserved_count) ile sağlayıcı maliyet/model
--    telemetrisi (provider_metadata) birbirinden ayrılır.
create table if not exists public.ai_quota_reservations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  feature_key text not null,
  period_key text,
  idempotency_key text not null,
  reserved_count integer not null check (reserved_count > 0),
  reserved_value bigint not null default 0 check (reserved_value >= 0),
  status text not null default 'reserved' check (status in ('reserved', 'committed', 'refunded')),
  failure_reason text,
  provider_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  finalized_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint ai_quota_reservations_org_feature_idempotency_unique unique (org_id, feature_key, idempotency_key)
);

create index if not exists idx_ai_quota_reservations_org_feature_status
  on public.ai_quota_reservations(org_id, feature_key, status, created_at desc);

create index if not exists idx_ai_quota_reservations_user_created
  on public.ai_quota_reservations(user_id, created_at desc);

alter table public.ai_quota_reservations enable row level security;

drop policy if exists "Organization members can view own quota reservations" on public.ai_quota_reservations;
create policy "Organization members can view own quota reservations"
on public.ai_quota_reservations
for select
to authenticated
using (
  public.is_organization_member(org_id)
  and (
    user_id = auth.uid()
    or public.is_organization_admin(org_id)
  )
);

-- 2) Yetkisiz doğrudan kota / abonelik / demo yazımlarını kapat (minimum yetki)
revoke all on table public.ai_quota_reservations from public, anon;
revoke insert, update, delete on table public.ai_quota_reservations from authenticated;
grant select on table public.ai_quota_reservations to authenticated;

revoke insert, update, delete on table public.feature_usage from public, anon, authenticated;
revoke insert, update, delete on table public.organization_subscriptions from public, anon, authenticated;
revoke insert, update, delete on table public.plan_features from public, anon, authenticated;

-- Doğrudan istemci INSERT ile sınırsız süreli OSGB demo oluşturma açığını kapat
-- (Demo başlatma yalnızca SECURITY DEFINER start_osgb_demo_subscription RPC'si ile yapılabilir)
drop policy if exists "Users can insert own demo subscriptions" on public.user_demo_subscriptions;
revoke insert, update, delete on table public.user_demo_subscriptions from public, anon, authenticated;
grant select on table public.user_demo_subscriptions to authenticated;

-- Çapraz organizasyon kota tüketimi/DoS riskini kapat: iç org bazlı RPC'leri istemciden gizle
do $$
begin
  if to_regprocedure('public.increment_feature_usage_for_org(uuid, text, integer, bigint)') is not null then
    revoke all on function public.increment_feature_usage_for_org(uuid, text, integer, bigint) from public, anon, authenticated;
    grant execute on function public.increment_feature_usage_for_org(uuid, text, integer, bigint) to service_role;
  end if;

  if to_regprocedure('public.check_feature_access_for_org(uuid, text)') is not null then
    revoke all on function public.check_feature_access_for_org(uuid, text) from public, anon, authenticated;
    grant execute on function public.check_feature_access_for_org(uuid, text) to service_role;
  end if;
end
$$;

-- 3) Süre dolumu ve aktif demo kontrolünü içeren merkezi plan çözümleyici
create or replace function public.resolve_effective_org_plan(
  p_org_id uuid,
  p_user_id uuid default auth.uid()
)
returns table (
  plan_code text,
  is_expired boolean,
  effective_status text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_has_active_demo boolean := false;
  v_sub record;
begin
  if p_org_id is null then
    return query select 'free'::text, false, 'free'::text;
    return;
  end if;

  if p_user_id is not null then
    select exists (
      select 1
      from public.user_demo_subscriptions uds
      where uds.user_id = p_user_id
        and uds.demo_type = 'osgb_full_demo'
        and uds.status = 'active'
        and uds.ends_at > now()
        and (uds.organization_id is null or uds.organization_id = p_org_id)
    )
    into v_has_active_demo;

    if v_has_active_demo then
      return query select 'osgb'::text, false, 'demo'::text;
      return;
    end if;
  end if;

  select
    os.plan_code,
    os.status,
    os.ends_at,
    os.trial_ends_at,
    os.current_period_end
  into v_sub
  from public.organization_subscriptions os
  where os.org_id = p_org_id
  order by
    case os.status when 'active' then 0 when 'trialing' then 1 when 'past_due' then 2 else 3 end,
    os.updated_at desc
  limit 1;

  if not found then
    return query select 'free'::text, false, 'free'::text;
    return;
  end if;

  if lower(coalesce(v_sub.plan_code, 'free')) = 'free' then
    return query select 'free'::text, false, coalesce(v_sub.status, 'active')::text;
    return;
  end if;

  if v_sub.status in ('canceled', 'past_due') then
    return query select 'free'::text, true, v_sub.status::text;
    return;
  end if;

  if v_sub.status = 'trialing' and v_sub.trial_ends_at is not null and v_sub.trial_ends_at <= now() then
    return query select 'free'::text, true, 'trial_expired'::text;
    return;
  end if;

  if v_sub.ends_at is not null and v_sub.ends_at <= now() then
    return query select 'free'::text, true, 'expired'::text;
    return;
  end if;

  if v_sub.status = 'active' and v_sub.current_period_end is not null and v_sub.current_period_end <= now() then
    return query select 'free'::text, true, 'expired'::text;
    return;
  end if;

  return query select v_sub.plan_code::text, false, v_sub.status::text;
end;
$$;

-- 4) DB seviyesinde aktif OSGB abonelik / demo yetki doğrulaması
--    Faz 2.1 organizasyon izolasyonunu koruyarak OSGB paket/demo kontrolünü RLS'e taşır.
create or replace function public.has_active_osgb_access(_organization_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_plan record;
begin
  if _organization_id is null or auth.uid() is null then
    return false;
  end if;

  if public.is_platform_admin() then
    return true;
  end if;

  select *
  into v_plan
  from public.resolve_effective_org_plan(_organization_id, auth.uid())
  limit 1;

  return lower(coalesce(v_plan.plan_code, 'free')) = 'osgb'
    and coalesce(v_plan.is_expired, false) = false;
end;
$$;

create or replace function public.is_osgb_org_member(_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    public.is_active_workspace_member(_organization_id)
    and public.has_active_osgb_access(_organization_id)
$$;

create or replace function public.is_osgb_org_role(_organization_id uuid, _roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    public.has_active_osgb_access(_organization_id)
    and exists (
      select 1
      from public.profiles p
      join public.organization_members om
        on om.organization_id = _organization_id
       and om.user_id = p.id
       and om.status = 'active'
      where p.id = auth.uid()
        and coalesce(p.is_active, true) = true
        and coalesce(p.active_workspace_id, p.organization_id) = _organization_id
        and lower(coalesce(om.role, '')) = any (select lower(value) from unnest(_roles) as value)
    )
$$;

-- 5) Mevcut feature limit fonksiyonlarını süre dolumu ve advisory lock ile güçlendir
create or replace function public.check_feature_access_for_org(
  p_org_id uuid,
  p_feature_key text
)
returns table (
  org_id uuid,
  plan_code text,
  feature_key text,
  is_enabled boolean,
  limit_value integer,
  period text,
  current_usage integer,
  current_value bigint,
  allowed boolean,
  reason text
)
language sql
security definer
set search_path = public, pg_temp
as $$
  with effective_plan as (
    select *
    from public.resolve_effective_org_plan(p_org_id, auth.uid())
    limit 1
  ),
  feature_row as (
    select
      p_org_id as org_id,
      ep.plan_code,
      ep.is_expired,
      pf.feature_key,
      pf.is_enabled,
      pf.limit_value,
      pf.period,
      coalesce(fu.usage_count, 0)::integer as current_usage,
      coalesce(fu.usage_value, 0)::bigint as current_value
    from effective_plan ep
    join public.plan_features pf
      on pf.plan_code = ep.plan_code
     and pf.feature_key = p_feature_key
    left join public.feature_usage fu
      on fu.org_id = p_org_id
     and fu.feature_key = pf.feature_key
     and fu.period_key is not distinct from public.get_current_period_key(pf.period)
    limit 1
  )
  select
    fr.org_id,
    fr.plan_code,
    coalesce(fr.feature_key, p_feature_key) as feature_key,
    coalesce(fr.is_enabled, false) as is_enabled,
    fr.limit_value,
    fr.period,
    coalesce(fr.current_usage, 0) as current_usage,
    coalesce(fr.current_value, 0) as current_value,
    case
      when fr.feature_key is null then false
      when fr.is_enabled is not true then false
      when fr.limit_value is null then true
      when fr.current_usage < fr.limit_value then true
      else false
    end as allowed,
    case
      when fr.is_expired is true and (fr.feature_key is null or fr.is_enabled is not true) then 'subscription_expired'
      when fr.feature_key is null then 'feature_not_found'
      when fr.is_enabled is not true then 'disabled'
      when fr.limit_value is null then 'allowed'
      when fr.current_usage < fr.limit_value then 'allowed'
      else 'limit_reached'
    end as reason
  from feature_row fr
  union all
  select
    p_org_id,
    (select ep.plan_code from effective_plan ep limit 1),
    p_feature_key,
    false,
    null::integer,
    null::text,
    0,
    0::bigint,
    false,
    case
      when coalesce((select ep.is_expired from effective_plan ep limit 1), false) then 'subscription_expired'
      else 'feature_not_found'
    end
  where not exists (select 1 from feature_row)
$$;

create or replace function public.increment_feature_usage_for_org(
  p_org_id uuid,
  p_feature_key text,
  p_by_count integer default 1,
  p_by_value bigint default 0
)
returns table (
  out_org_id uuid,
  out_feature_key text,
  out_period_key text,
  out_usage_count integer,
  out_usage_value bigint
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_access record;
  v_period_key text;
begin
  if p_org_id is null then
    raise exception 'Organization not found for feature limit check';
  end if;

  if coalesce(trim(p_feature_key), '') = '' then
    raise exception 'Feature key is required';
  end if;

  -- Eş zamanlı tablo/RPC yazımlarında TOCTOU yarışını önle
  perform pg_advisory_xact_lock(hashtextextended(p_org_id::text || ':' || p_feature_key, 0));

  select *
  into v_access
  from public.check_feature_access_for_org(p_org_id, p_feature_key)
  limit 1;

  if coalesce(v_access.allowed, false) = false then
    raise exception 'Feature limit denied for %: %', p_feature_key, coalesce(v_access.reason, 'not_allowed');
  end if;

  if v_access.limit_value is not null
     and (coalesce(v_access.current_usage, 0) + greatest(coalesce(p_by_count, 1), 0)) > v_access.limit_value then
    raise exception 'Feature limit exceeded for %', p_feature_key;
  end if;

  v_period_key := public.get_current_period_key(v_access.period);

  insert into public.feature_usage (
    org_id,
    feature_key,
    period_key,
    usage_count,
    usage_value
  )
  values (
    p_org_id,
    p_feature_key,
    v_period_key,
    greatest(coalesce(p_by_count, 1), 0),
    greatest(coalesce(p_by_value, 0), 0)
  )
  on conflict (org_id, feature_key, period_key)
  do update
    set usage_count = public.feature_usage.usage_count + greatest(excluded.usage_count, 0),
        usage_value = public.feature_usage.usage_value + greatest(excluded.usage_value, 0),
        updated_at = now();

  return query
  select
    fu.org_id,
    fu.feature_key,
    fu.period_key,
    fu.usage_count,
    fu.usage_value
  from public.feature_usage fu
  where fu.org_id = p_org_id
    and fu.feature_key = p_feature_key
    and fu.period_key is not distinct from v_period_key
  limit 1;
end;
$$;

-- 6) Atomik, idempotent kota rezervasyonu (TEK işlemde kontrol + tüketim + kayıt)
create or replace function public.reserve_my_feature_quota(
  p_feature_key text,
  p_idempotency_key text,
  p_by_count integer default 1,
  p_by_value bigint default 0
)
returns table (
  allowed boolean,
  reason text,
  reservation_id uuid,
  status text,
  replayed boolean,
  org_id uuid,
  plan_code text,
  period_key text,
  usage_count integer,
  limit_value integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_org_id uuid;
  v_feature_key text := trim(coalesce(p_feature_key, ''));
  v_idempotency_key text := trim(coalesce(p_idempotency_key, ''));
  v_by_count integer := coalesce(p_by_count, 1);
  v_by_value bigint := greatest(coalesce(p_by_value, 0), 0);
  v_existing public.ai_quota_reservations%rowtype;
  v_effective record;
  v_feature record;
  v_period_key text;
  v_current_usage integer := 0;
  v_next_usage integer := 0;
  v_reservation_id uuid;
begin
  if v_uid is null then
    return query select false, 'not_authenticated'::text, null::uuid, null::text, false, null::uuid, null::text, null::text, 0, null::integer;
    return;
  end if;

  if v_feature_key = '' or v_idempotency_key = '' or length(v_idempotency_key) > 128 or v_by_count <= 0 then
    return query select false, 'invalid_request'::text, null::uuid, null::text, false, null::uuid, null::text, null::text, 0, null::integer;
    return;
  end if;

  v_org_id := coalesce(public.get_active_workspace_id(), public.get_my_organization_id());
  if v_org_id is null or not public.is_active_workspace_member(v_org_id) then
    return query select false, 'organization_required'::text, null::uuid, null::text, false, null::uuid, null::text, null::text, 0, null::integer;
    return;
  end if;

  -- Organizasyon + özellik bazlı işlem kilidi: paralel isteklerde TOCTOU imkansız
  perform pg_advisory_xact_lock(hashtextextended(v_org_id::text || ':' || v_feature_key, 0));

  -- 1) İdempotency kontrolü: aynı istek anahtarı ikinci kez kota düşmez
  select *
  into v_existing
  from public.ai_quota_reservations r
  where r.org_id = v_org_id
    and r.feature_key = v_feature_key
    and r.idempotency_key = v_idempotency_key
  limit 1;

  if found then
    if v_existing.user_id <> v_uid then
      return query select false, 'idempotency_conflict'::text, null::uuid, null::text, false, v_org_id, null::text, v_existing.period_key, 0, null::integer;
      return;
    end if;

    if v_existing.status = 'refunded' then
      return query select false, 'already_refunded'::text, v_existing.id, v_existing.status, true, v_org_id, null::text, v_existing.period_key, 0, null::integer;
      return;
    end if;

    select coalesce(fu.usage_count, 0)
    into v_current_usage
    from public.feature_usage fu
    where fu.org_id = v_org_id
      and fu.feature_key = v_feature_key
      and fu.period_key is not distinct from v_existing.period_key
    limit 1;

    return query select true, 'replayed'::text, v_existing.id, v_existing.status, true, v_org_id, null::text, v_existing.period_key, coalesce(v_current_usage, 0), null::integer;
    return;
  end if;

  -- 2) Aktif ve süresi dolmamış abonelik / demo planını çöz
  select *
  into v_effective
  from public.resolve_effective_org_plan(v_org_id, v_uid)
  limit 1;

  select pf.is_enabled, pf.limit_value, pf.period
  into v_feature
  from public.plan_features pf
  where pf.plan_code = v_effective.plan_code
    and pf.feature_key = v_feature_key
  limit 1;

  if not found then
    return query select
      false,
      case when coalesce(v_effective.is_expired, false) then 'subscription_expired' else 'feature_not_found' end::text,
      null::uuid,
      null::text,
      false,
      v_org_id,
      v_effective.plan_code,
      null::text,
      0,
      null::integer;
    return;
  end if;

  if v_feature.is_enabled is not true then
    return query select
      false,
      case when coalesce(v_effective.is_expired, false) then 'subscription_expired' else 'disabled' end::text,
      null::uuid,
      null::text,
      false,
      v_org_id,
      v_effective.plan_code,
      null::text,
      0,
      v_feature.limit_value;
    return;
  end if;

  v_period_key := public.get_current_period_key(v_feature.period);

  select coalesce(fu.usage_count, 0)
  into v_current_usage
  from public.feature_usage fu
  where fu.org_id = v_org_id
    and fu.feature_key = v_feature_key
    and fu.period_key is not distinct from v_period_key
  limit 1;

  if v_feature.limit_value is not null and (coalesce(v_current_usage, 0) + v_by_count) > v_feature.limit_value then
    return query select
      false,
      'limit_reached'::text,
      null::uuid,
      null::text,
      false,
      v_org_id,
      v_effective.plan_code,
      v_period_key,
      coalesce(v_current_usage, 0),
      v_feature.limit_value;
    return;
  end if;

  -- 3) Tek atomik işlemde kotayı rezerve et ve kullanım sayacını artır
  insert into public.feature_usage (
    org_id,
    feature_key,
    period_key,
    usage_count,
    usage_value
  )
  values (
    v_org_id,
    v_feature_key,
    v_period_key,
    v_by_count,
    v_by_value
  )
  on conflict (org_id, feature_key, period_key)
  do update
    set usage_count = public.feature_usage.usage_count + excluded.usage_count,
        usage_value = public.feature_usage.usage_value + excluded.usage_value,
        updated_at = now()
  returning public.feature_usage.usage_count into v_next_usage;

  insert into public.ai_quota_reservations (
    org_id,
    user_id,
    feature_key,
    period_key,
    idempotency_key,
    reserved_count,
    reserved_value,
    status
  )
  values (
    v_org_id,
    v_uid,
    v_feature_key,
    v_period_key,
    v_idempotency_key,
    v_by_count,
    v_by_value,
    'reserved'
  )
  returning id into v_reservation_id;

  return query select
    true,
    'reserved'::text,
    v_reservation_id,
    'reserved'::text,
    false,
    v_org_id,
    v_effective.plan_code,
    v_period_key,
    coalesce(v_next_usage, v_by_count),
    v_feature.limit_value;
end;
$$;

-- 7) İdempotent kesinleştirme (AI yanıtı başarılı olunca sağlayıcı metadata'sını ayırarak kaydeder)
create or replace function public.commit_my_feature_quota(
  p_reservation_id uuid,
  p_provider_metadata jsonb default '{}'::jsonb
)
returns table (
  committed boolean,
  already_finalized boolean,
  status text,
  reason text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_res public.ai_quota_reservations%rowtype;
begin
  if v_uid is null then
    return query select false, false, null::text, 'not_authenticated'::text;
    return;
  end if;

  select *
  into v_res
  from public.ai_quota_reservations r
  where r.id = p_reservation_id
  for update;

  if not found then
    return query select false, false, null::text, 'reservation_not_found'::text;
    return;
  end if;

  if v_res.user_id <> v_uid or not public.is_active_workspace_member(v_res.org_id) then
    return query select false, false, null::text, 'forbidden'::text;
    return;
  end if;

  if v_res.status = 'committed' then
    return query select true, true, v_res.status, 'already_committed'::text;
    return;
  end if;

  if v_res.status = 'refunded' then
    return query select false, true, v_res.status, 'already_refunded'::text;
    return;
  end if;

  update public.ai_quota_reservations
  set
    status = 'committed',
    provider_metadata = coalesce(p_provider_metadata, '{}'::jsonb),
    finalized_at = now(),
    updated_at = now()
  where id = v_res.id;

  return query select true, false, 'committed'::text, 'committed'::text;
end;
$$;

-- 8) İdempotent kota iadesi (başarısız AI çağrısı/timeout/ağ hatasında tek seferlik iade)
create or replace function public.refund_my_feature_quota(
  p_reservation_id uuid,
  p_failure_reason text default null,
  p_provider_metadata jsonb default '{}'::jsonb
)
returns table (
  refunded boolean,
  already_refunded boolean,
  status text,
  reason text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_res public.ai_quota_reservations%rowtype;
begin
  if v_uid is null then
    return query select false, false, null::text, 'not_authenticated'::text;
    return;
  end if;

  select *
  into v_res
  from public.ai_quota_reservations r
  where r.id = p_reservation_id
  for update;

  if not found then
    return query select false, false, null::text, 'reservation_not_found'::text;
    return;
  end if;

  if v_res.user_id <> v_uid or not public.is_active_workspace_member(v_res.org_id) then
    return query select false, false, null::text, 'forbidden'::text;
    return;
  end if;

  if v_res.status = 'refunded' then
    return query select false, true, v_res.status, 'already_refunded'::text;
    return;
  end if;

  if v_res.status = 'committed' then
    return query select false, false, v_res.status, 'already_committed'::text;
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_res.org_id::text || ':' || v_res.feature_key, 0));

  update public.feature_usage fu
  set
    usage_count = greatest(0, fu.usage_count - v_res.reserved_count),
    usage_value = greatest(0, fu.usage_value - v_res.reserved_value),
    updated_at = now()
  where fu.org_id = v_res.org_id
    and fu.feature_key = v_res.feature_key
    and fu.period_key is not distinct from v_res.period_key;

  update public.ai_quota_reservations
  set
    status = 'refunded',
    failure_reason = left(coalesce(nullif(trim(p_failure_reason), ''), 'provider_failure'), 500),
    provider_metadata = coalesce(p_provider_metadata, '{}'::jsonb),
    finalized_at = now(),
    updated_at = now()
  where id = v_res.id;

  return query select true, false, 'refunded'::text, 'refunded'::text;
end;
$$;

-- 9) Yetki sınırları (least privilege)
revoke all on function public.resolve_effective_org_plan(uuid, uuid) from public, anon, authenticated;
grant execute on function public.resolve_effective_org_plan(uuid, uuid) to service_role;

revoke all on function public.has_active_osgb_access(uuid) from public, anon;
grant execute on function public.has_active_osgb_access(uuid) to authenticated, service_role;

revoke all on function public.is_osgb_org_member(uuid) from public, anon;
grant execute on function public.is_osgb_org_member(uuid) to authenticated, service_role;

revoke all on function public.is_osgb_org_role(uuid, text[]) from public, anon;
grant execute on function public.is_osgb_org_role(uuid, text[]) to authenticated, service_role;

revoke all on function public.reserve_my_feature_quota(text, text, integer, bigint) from public, anon;
grant execute on function public.reserve_my_feature_quota(text, text, integer, bigint) to authenticated, service_role;

revoke all on function public.commit_my_feature_quota(uuid, jsonb) from public, anon;
grant execute on function public.commit_my_feature_quota(uuid, jsonb) to authenticated, service_role;

revoke all on function public.refund_my_feature_quota(uuid, text, jsonb) from public, anon;
grant execute on function public.refund_my_feature_quota(uuid, text, jsonb) to authenticated, service_role;
