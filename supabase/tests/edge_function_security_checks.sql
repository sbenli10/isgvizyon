do $$
begin
  if not exists (
    select 1 from pg_tables
    where schemaname = 'public' and tablename = 'edge_function_rate_limits' and rowsecurity
  ) then
    raise exception 'edge_function_rate_limits must exist with RLS enabled';
  end if;

  if has_table_privilege('anon', 'public.edge_function_rate_limits', 'select')
     or has_table_privilege('authenticated', 'public.edge_function_rate_limits', 'select') then
    raise exception 'rate limit counters must not be readable by application roles';
  end if;

  if has_function_privilege(
    'authenticated',
    'public.consume_edge_function_rate_limit(text,text,integer,integer)',
    'execute'
  ) then
    raise exception 'rate limit RPC must only be executable by service_role';
  end if;
end;
$$;

begin;
set local role service_role;
select public.consume_edge_function_rate_limit('security-test', 'actor-a', 1, 60) as first_request_allowed;
select not public.consume_edge_function_rate_limit('security-test', 'actor-a', 1, 60) as second_request_rejected;
rollback;
