begin;

-- Faz 2A verifies organization-scoped read access without changing any write policy.
alter table public.companies enable row level security;
alter table public.employees enable row level security;

drop policy if exists "Active workspace members can view companies" on public.companies;
create policy "Active workspace members can view companies"
on public.companies
for select
to authenticated
using (
  (organization_id is not null and public.is_active_workspace_member(organization_id))
  or (organization_id is null and user_id = auth.uid())
);

-- Restrictive policies are ANDed with every permissive SELECT policy. This
-- protects the scope even if an older dashboard-created policy is not present
-- in the migration archive.
drop policy if exists "Company reads require active workspace" on public.companies;
create policy "Company reads require active workspace"
on public.companies
as restrictive
for select
to authenticated
using (
  (organization_id is not null and public.is_active_workspace_member(organization_id))
  or (organization_id is null and user_id = auth.uid())
);

-- The old owner-only SELECT policy is permissive and would bypass active-workspace
-- isolation for an employee whose owner has switched to a different workspace.
drop policy if exists "Users can view own employees" on public.employees;
drop policy if exists "Active workspace members can view employees" on public.employees;
create policy "Active workspace members can view employees"
on public.employees
for select
to authenticated
using (
  exists (
    select 1
    from public.companies company
    where company.id = employees.company_id
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid() and employees.user_id = auth.uid())
      )
  )
);

drop policy if exists "Employee reads require active workspace" on public.employees;
create policy "Employee reads require active workspace"
on public.employees
as restrictive
for select
to authenticated
using (
  exists (
    select 1
    from public.companies company
    where company.id = employees.company_id
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid() and employees.user_id = auth.uid())
      )
  )
);

commit;
