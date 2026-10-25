create extension if not exists pgcrypto with schema extensions;

create table if not exists public.edge_function_rate_limits (
  function_name text not null,
  actor_key_hash text not null,
  window_started_at timestamptz not null,
  request_count integer not null default 1 check (request_count > 0),
  updated_at timestamptz not null default now(),
  primary key (function_name, actor_key_hash, window_started_at)
);

alter table public.edge_function_rate_limits enable row level security;

revoke all on public.edge_function_rate_limits from anon, authenticated;

create or replace function public.consume_edge_function_rate_limit(
  p_function_name text,
  p_actor_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_window timestamptz;
  v_hash text;
  v_count integer;
begin
  if coalesce(length(trim(p_function_name)), 0) = 0
     or coalesce(length(p_actor_key), 0) = 0
     or p_limit < 1
     or p_window_seconds < 1
     or p_window_seconds > 86400 then
    raise exception 'invalid rate limit parameters' using errcode = '22023';
  end if;

  v_window := to_timestamp(
    floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds
  );
  v_hash := encode(digest(convert_to(p_actor_key, 'UTF8'), 'sha256'), 'hex');

  insert into public.edge_function_rate_limits (
    function_name, actor_key_hash, window_started_at, request_count, updated_at
  ) values (
    trim(p_function_name), v_hash, v_window, 1, v_now
  )
  on conflict (function_name, actor_key_hash, window_started_at)
  do update set
    request_count = public.edge_function_rate_limits.request_count + 1,
    updated_at = excluded.updated_at
  returning request_count into v_count;

  delete from public.edge_function_rate_limits
  where window_started_at < v_now - interval '2 days';

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_edge_function_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_edge_function_rate_limit(text, text, integer, integer) to service_role;

comment on table public.edge_function_rate_limits is
  'Server-side fixed-window rate limit counters for Edge Functions. Actor identifiers are SHA-256 hashed.';
