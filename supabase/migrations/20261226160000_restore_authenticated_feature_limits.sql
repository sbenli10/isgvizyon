begin;
set local lock_timeout = '3s';

create or replace function public.check_my_feature_access(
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
  with feature_row as (
    select *
    from public.get_my_subscription_features()
    where feature_key = p_feature_key
      and public.is_active_workspace_member(org_id)
    limit 1
  )
  select
    fr.org_id,
    fr.plan_code,
    fr.feature_key,
    fr.is_enabled,
    fr.limit_value,
    fr.period,
    fr.current_usage,
    fr.current_value,
    case
      when fr.feature_key is null then false
      when fr.is_enabled is not true then false
      when fr.limit_value is null then true
      when fr.current_usage < fr.limit_value then true
      else false
    end as allowed,
    case
      when fr.feature_key is null then 'feature_not_found'
      when fr.is_enabled is not true then 'disabled'
      when fr.limit_value is null then 'allowed'
      when fr.current_usage < fr.limit_value then 'allowed'
      else 'limit_reached'
    end as reason
  from feature_row fr
$$;

create or replace function public.increment_my_feature_usage(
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
  v_org_id uuid;
  v_plan_code text;
  v_period text;
  v_period_key text;
  v_enabled boolean;
  v_limit integer;
  v_current_usage integer;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if coalesce(trim(p_feature_key), '') = '' then
    raise exception 'Feature key is required';
  end if;

  v_org_id := public.get_my_organization_id();

  if v_org_id is null or not public.is_active_workspace_member(v_org_id) then
    raise exception 'Organization not found for current user';
  end if;

  select
    os.plan_code,
    pf.period,
    pf.is_enabled,
    pf.limit_value
  into
    v_plan_code,
    v_period,
    v_enabled,
    v_limit
  from public.organization_subscriptions os
  join public.plan_features pf
    on pf.plan_code = os.plan_code
  where os.org_id = v_org_id
    and os.status in ('active', 'trialing', 'past_due')
    and pf.feature_key = p_feature_key
  limit 1;

  if v_plan_code is null then
    raise exception 'Feature entitlement not found';
  end if;

  if v_enabled is not true then
    raise exception 'Feature is disabled for current plan';
  end if;

  v_period_key := public.get_current_period_key(v_period);

  perform pg_advisory_xact_lock(hashtextextended(v_org_id::text || ':' || p_feature_key, 0));

  select coalesce(fu.usage_count, 0)
  into v_current_usage
  from public.feature_usage fu
  where fu.org_id = v_org_id
    and fu.feature_key = p_feature_key
    and fu.period_key is not distinct from v_period_key
  limit 1;

  if v_limit is not null and (coalesce(v_current_usage, 0) + greatest(p_by_count, 0)) > v_limit then
    raise exception 'Feature limit exceeded for %', p_feature_key;
  end if;

  insert into public.feature_usage (
    org_id,
    feature_key,
    period_key,
    usage_count,
    usage_value
  )
  values (
    v_org_id,
    p_feature_key,
    v_period_key,
    greatest(p_by_count, 0),
    greatest(p_by_value, 0)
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
  where fu.org_id = v_org_id
    and fu.feature_key = p_feature_key
    and fu.period_key is not distinct from v_period_key
  limit 1;
end;
$$;

revoke execute on function public.check_my_feature_access(text),
  public.increment_my_feature_usage(text,integer,bigint) from public, anon;
grant execute on function public.check_my_feature_access(text),
  public.increment_my_feature_usage(text,integer,bigint) to authenticated;
commit;
