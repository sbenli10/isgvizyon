-- Faz 2.3: AI idempotency içerik parmak izi (request_fingerprint), eş zamanlı
-- yinelenen istek engeli ve yarım kalan (stale reserved) kota rezervasyonlarının
-- güvenli uzlaştırma/temizleme fonksiyonu.
--
-- Bağımlılıklar:
--   - 20261227003000_atomic_ai_quota_and_osgb_entitlements.sql
--
-- Not: Bu migration herhangi bir canlı cron görevi oluşturmaz veya etkinleştirmez.

alter table public.ai_quota_reservations
  add column if not exists request_fingerprint text,
  add column if not exists expires_at timestamptz not null default (now() + interval '15 minutes');

create index if not exists idx_ai_quota_reservations_stale_reserved
  on public.ai_quota_reservations(expires_at)
  where status = 'reserved';

-- Eski 4 parametreli imzayı kaldırıp geriye uyumlu varsayılan parametreli 6 parametreli
-- sürüme yükselterek fonksiyon çakışmasını önle
drop function if exists public.reserve_my_feature_quota(text, text, integer, bigint);

create or replace function public.reserve_my_feature_quota(
  p_feature_key text,
  p_idempotency_key text,
  p_by_count integer default 1,
  p_by_value bigint default 0,
  p_request_fingerprint text default null,
  p_lease_ttl_seconds integer default 900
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
  v_fingerprint text := nullif(left(trim(coalesce(p_request_fingerprint, '')), 128), '');
  v_by_count integer := coalesce(p_by_count, 1);
  v_by_value bigint := greatest(coalesce(p_by_value, 0), 0);
  v_ttl_seconds integer := least(greatest(coalesce(p_lease_ttl_seconds, 900), 120), 3600);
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

  perform pg_advisory_xact_lock(hashtextextended(v_org_id::text || ':' || v_feature_key, 0));

  -- 1) İdempotency kontrolü: kullanıcı, organizasyon, içerik parmak izi ve durum denetimi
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

    if v_existing.request_fingerprint is not null
       and v_fingerprint is not null
       and v_existing.request_fingerprint <> v_fingerprint then
      return query select false, 'idempotency_payload_mismatch'::text, v_existing.id, v_existing.status, true, v_org_id, null::text, v_existing.period_key, 0, null::integer;
      return;
    end if;

    if v_existing.status = 'refunded' then
      return query select false, 'already_refunded'::text, v_existing.id, v_existing.status, true, v_org_id, null::text, v_existing.period_key, 0, null::integer;
      return;
    end if;

    -- Aynı idempotency anahtarıyla devam eden veya tamamlanmış bir çağrı ikinci kez
    -- sağlayıcıyı tetiklememeli ve ikinci kez kota düşmemelidir
    if v_existing.status = 'reserved' then
      return query select false, 'in_flight'::text, v_existing.id, v_existing.status, true, v_org_id, null::text, v_existing.period_key, 0, null::integer;
      return;
    end if;

    if v_existing.status = 'committed' then
      return query select false, 'already_committed'::text, v_existing.id, v_existing.status, true, v_org_id, null::text, v_existing.period_key, 0, null::integer;
      return;
    end if;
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

  -- 3) Tek atomik işlemde kotayı rezerve et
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
    request_fingerprint,
    reserved_count,
    reserved_value,
    status,
    expires_at
  )
  values (
    v_org_id,
    v_uid,
    v_feature_key,
    v_period_key,
    v_idempotency_key,
    v_fingerprint,
    v_by_count,
    v_by_value,
    'reserved',
    now() + make_interval(secs => v_ttl_seconds)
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

-- 4) Yarım kalan (process crash / OOM / ağ kopması sonrası 'reserved' kalan)
--    rezervasyonların güvenli, kilit çakışmasız (SKIP LOCKED) uzlaştırma fonksiyonu.
--    Not: Minimum 120 sn güvenlik tabanı (varsayılan 900 sn = 15 dk) ile devam eden
--    AI çağrılarının yanlışlıkla iade edilmesini engeller. Canlı cron kurulmaz.
create or replace function public.reconcile_stale_ai_quota_reservations(
  p_stale_after_seconds integer default 900,
  p_batch_limit integer default 100
)
returns table (
  reconciled_count integer,
  refunded_quota_units integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_min_age_seconds integer := greatest(coalesce(p_stale_after_seconds, 900), 120);
  v_limit integer := least(greatest(coalesce(p_batch_limit, 100), 1), 500);
  v_reconciled integer := 0;
  v_refunded_units integer := 0;
  v_res public.ai_quota_reservations%rowtype;
begin
  for v_res in
    select *
    from public.ai_quota_reservations r
    where r.status = 'reserved'
      and least(
        coalesce(r.expires_at, r.created_at + make_interval(secs => v_min_age_seconds)),
        r.created_at + make_interval(secs => v_min_age_seconds)
      ) <= now()
    order by r.created_at asc
    limit v_limit
    for update skip locked
  loop
    perform pg_advisory_xact_lock(hashtextextended(v_res.org_id::text || ':' || v_res.feature_key, 0));

    -- Çift iade önlemi: yalnızca hâlâ 'reserved' olan satırı güncelle
    update public.ai_quota_reservations
    set
      status = 'refunded',
      failure_reason = 'stale_reservation_timeout',
      provider_metadata = coalesce(provider_metadata, '{}'::jsonb) || jsonb_build_object(
        'reconciled_at', now(),
        'reconciliation_source', 'stale_lease_cleanup',
        'stale_after_seconds', v_min_age_seconds
      ),
      finalized_at = now(),
      updated_at = now()
    where id = v_res.id
      and status = 'reserved';

    if found then
      update public.feature_usage fu
      set
        usage_count = greatest(0, fu.usage_count - v_res.reserved_count),
        usage_value = greatest(0, fu.usage_value - v_res.reserved_value),
        updated_at = now()
      where fu.org_id = v_res.org_id
        and fu.feature_key = v_res.feature_key
        and fu.period_key is not distinct from v_res.period_key;

      v_reconciled := v_reconciled + 1;
      v_refunded_units := v_refunded_units + v_res.reserved_count;
    end if;
  end loop;

  return query select v_reconciled, v_refunded_units;
end;
$$;

revoke all on function public.reserve_my_feature_quota(text, text, integer, bigint, text, integer) from public, anon;
grant execute on function public.reserve_my_feature_quota(text, text, integer, bigint, text, integer) to authenticated, service_role;

revoke all on function public.reconcile_stale_ai_quota_reservations(integer, integer) from public, anon, authenticated;
grant execute on function public.reconcile_stale_ai_quota_reservations(integer, integer) to service_role;
