begin;

-- `companies` is the canonical source used by inspections, risks, CAPA, PPE and
-- the mobile directory. `isgkatip_companies` remains the source for OSGB field
-- visits, tasks and incidents. Keep an explicit, durable bridge between them.
alter table public.isgkatip_companies
  add column if not exists canonical_company_id uuid
    references public.companies(id) on delete set null;

create index if not exists idx_isgkatip_companies_canonical_company
  on public.isgkatip_companies(org_id, canonical_company_id)
  where canonical_company_id is not null;

-- Repair legacy canonical rows that were inserted before organization_id was
-- consistently written. Prefer an unambiguous SGK/tax identity, then fall back
-- to the owner's active organization as the legacy application did.
with matched as (
  select c.id, min(i.org_id::text)::uuid as organization_id
  from public.companies c
  join public.isgkatip_companies i
    on regexp_replace(coalesce(nullif(c.tax_number,''),c.id::text),'[^0-9A-Za-z]','','g') =
       regexp_replace(coalesce(nullif(i.tax_number,''),i.sgk_no),'[^0-9A-Za-z]','','g')
  where c.organization_id is null
  group by c.id
  having count(distinct i.org_id)=1
)
update public.companies c
set organization_id=m.organization_id
from matched m
where c.id=m.id and c.organization_id is null;

update public.companies c
set organization_id=coalesce(p.active_workspace_id,p.organization_id)
from public.profiles p
where c.organization_id is null
  and c.user_id=p.id
  and coalesce(p.active_workspace_id,p.organization_id) is not null;

-- First link exact SGK/tax identities. Only unambiguous matches are accepted.
with candidates as (
  select i.id as isgkatip_id,c.id as canonical_id,
    count(*) over(partition by i.id) as candidate_count
  from public.isgkatip_companies i
  join public.companies c on c.organization_id=i.org_id
  where i.canonical_company_id is null
    and regexp_replace(coalesce(nullif(c.tax_number,''),c.id::text),'[^0-9A-Za-z]','','g') =
        regexp_replace(coalesce(nullif(i.tax_number,''),i.sgk_no),'[^0-9A-Za-z]','','g')
)
update public.isgkatip_companies i
set canonical_company_id=x.canonical_id,updated_at=now()
from candidates x
where i.id=x.isgkatip_id and x.candidate_count=1;

-- Older web imports sometimes omitted the tax number. A normalized name may be
-- used only when it resolves to exactly one canonical row in the same workspace.
with candidates as (
  select i.id as isgkatip_id,c.id as canonical_id,
    count(*) over(partition by i.id) as candidate_count
  from public.isgkatip_companies i
  join public.companies c on c.organization_id=i.org_id
    and lower(regexp_replace(btrim(c.name),'\s+',' ','g')) =
        lower(regexp_replace(btrim(i.company_name),'\s+',' ','g'))
  where i.canonical_company_id is null
)
update public.isgkatip_companies i
set canonical_company_id=x.canonical_id,updated_at=now()
from candidates x
where i.id=x.isgkatip_id and x.candidate_count=1;

-- Preserve the identity needed by legacy RPCs that still resolve through
-- companies.tax_number while they are gradually migrated to the explicit link.
update public.companies c
set tax_number=coalesce(nullif(i.tax_number,''),i.sgk_no),updated_at=now()
from public.isgkatip_companies i
where i.canonical_company_id=c.id
  and nullif(btrim(coalesce(c.tax_number,'')),'') is null;

create or replace function public.set_company_workspace_scope()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_user uuid:=coalesce(new.user_id,auth.uid());
  v_org uuid;
begin
  if v_user is not null then
    select coalesce(p.active_workspace_id,p.organization_id)
    into v_org from public.profiles p where p.id=v_user;
    new.user_id:=v_user;
    new.organization_id:=coalesce(new.organization_id,v_org);
  end if;
  if auth.uid() is not null and new.organization_id is not null
     and not public.is_active_workspace_member(new.organization_id) then
    raise exception 'company_workspace_mismatch' using errcode='42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_company_workspace_scope on public.companies;
create trigger trg_set_company_workspace_scope
before insert or update of user_id,organization_id on public.companies
for each row execute function public.set_company_workspace_scope();

create or replace function public.ensure_canonical_company_for_isg(
  p_isgkatip_company_id uuid,
  p_actor uuid default null
)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  v_source public.isgkatip_companies%rowtype;
  v_company uuid;
  v_owner uuid;
  v_identity text;
begin
  select * into v_source
  from public.isgkatip_companies
  where id=p_isgkatip_company_id
  for update;

  if v_source.id is null or coalesce(v_source.is_deleted,false)
     or not coalesce(v_source.is_osgb_managed,false) then
    return null;
  end if;

  if v_source.canonical_company_id is not null
     and exists(select 1 from public.companies c where c.id=v_source.canonical_company_id and c.organization_id=v_source.org_id) then
    return v_source.canonical_company_id;
  end if;

  v_identity:=regexp_replace(coalesce(nullif(v_source.tax_number,''),v_source.sgk_no),'[^0-9A-Za-z]','','g');
  select c.id into v_company
  from public.companies c
  where c.organization_id=v_source.org_id
    and regexp_replace(coalesce(nullif(c.tax_number,''),c.id::text),'[^0-9A-Za-z]','','g')=v_identity
  order by c.updated_at desc nulls last
  limit 1;

  if v_company is null then
    select c.id into v_company
    from public.companies c
    where c.organization_id=v_source.org_id
      and lower(regexp_replace(btrim(c.name),'\s+',' ','g'))=
          lower(regexp_replace(btrim(v_source.company_name),'\s+',' ','g'))
    order by c.updated_at desc nulls last
    limit 1;
  end if;

  if v_company is null then
    select o.owner_id into v_owner from public.organizations o where o.id=v_source.org_id;
    v_owner:=coalesce(v_owner,p_actor,auth.uid());
    insert into public.companies(
      user_id,organization_id,name,tax_number,industry,employee_count,
      hazard_class,address,phone,email,is_active,notes
    ) values(
      v_owner,v_source.org_id,v_source.company_name,
      coalesce(nullif(v_source.tax_number,''),v_source.sgk_no),
      v_source.nace_code,greatest(coalesce(v_source.employee_count,0),0),
      v_source.hazard_class,v_source.address,v_source.phone,v_source.email,true,
      'Aktif İSG uzmanı atamasından güvenli biçimde eşlendi.'
    ) returning id into v_company;
  end if;

  update public.companies
  set tax_number=coalesce(nullif(tax_number,''),coalesce(nullif(v_source.tax_number,''),v_source.sgk_no)),
      organization_id=coalesce(organization_id,v_source.org_id),updated_at=now()
  where id=v_company;

  update public.isgkatip_companies
  set canonical_company_id=v_company,updated_at=now()
  where id=v_source.id;
  return v_company;
end;
$$;

-- Materialize only companies that already have an active IGU assignment. This
-- does not import every ISG-KATIP record into operational modules.
do $$
declare v_row record;
begin
  for v_row in
    select distinct a.company_id,a.user_id
    from public.osgb_assignments a
    join public.isgkatip_companies i on i.id=a.company_id and i.org_id=a.organization_id
    where a.status='active' and a.assigned_role='igu'
      and coalesce(i.is_deleted,false)=false and coalesce(i.is_osgb_managed,false)=true
      and (a.start_date is null or a.start_date<=timezone('Europe/Istanbul',now())::date)
      and (a.end_date is null or a.end_date>=timezone('Europe/Istanbul',now())::date)
  loop
    perform public.ensure_canonical_company_for_isg(v_row.company_id,v_row.user_id);
  end loop;
end;
$$;

create or replace function public.ensure_assigned_company_canonical()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  if new.status='active' and new.assigned_role='igu'
     and (new.start_date is null or new.start_date<=timezone('Europe/Istanbul',now())::date)
     and (new.end_date is null or new.end_date>=timezone('Europe/Istanbul',now())::date) then
    perform public.ensure_canonical_company_for_isg(new.company_id,new.user_id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_ensure_assigned_company_canonical on public.osgb_assignments;
create trigger trg_ensure_assigned_company_canonical
after insert or update of company_id,status,assigned_role,start_date,end_date
on public.osgb_assignments
for each row execute function public.ensure_assigned_company_canonical();

revoke all on function public.ensure_canonical_company_for_isg(uuid,uuid) from public,anon,authenticated;
revoke all on function public.ensure_assigned_company_canonical() from public,anon,authenticated;

create or replace function public.mobile_has_specialist_company_scope(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select exists(
    select 1 from public.osgb_personnel p
    where p.user_id=auth.uid() and p.organization_id=p_org
      and p.role='igu' and p.is_active=true
  )
$$;

create or replace function public.mobile_can_access_isgkatip_company(p_company uuid,p_org uuid)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select public.is_active_workspace_member(p_org) and (
    not public.mobile_has_specialist_company_scope(p_org)
    or exists(
      select 1
      from public.osgb_personnel p
      join public.osgb_assignments a on a.personnel_id=p.id
        and a.user_id=auth.uid() and a.organization_id=p_org
        and a.assigned_role='igu' and a.status='active'
      where p.user_id=auth.uid() and p.organization_id=p_org
        and p.role='igu' and p.is_active=true and a.company_id=p_company
        and (a.start_date is null or a.start_date<=timezone('Europe/Istanbul',now())::date)
        and (a.end_date is null or a.end_date>=timezone('Europe/Istanbul',now())::date)
    )
  )
$$;

create or replace function public.mobile_can_access_canonical_company(p_company uuid,p_org uuid)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select public.is_active_workspace_member(p_org) and (
    not public.mobile_has_specialist_company_scope(p_org)
    or exists(
      select 1
      from public.osgb_personnel p
      join public.osgb_assignments a on a.personnel_id=p.id
        and a.user_id=auth.uid() and a.organization_id=p_org
        and a.assigned_role='igu' and a.status='active'
      join public.isgkatip_companies i on i.id=a.company_id and i.org_id=p_org
      where p.user_id=auth.uid() and p.organization_id=p_org
        and p.role='igu' and p.is_active=true
        and coalesce(i.canonical_company_id,
          (select c.id from public.companies c
           where c.organization_id=p_org
             and regexp_replace(coalesce(nullif(c.tax_number,''),c.id::text),'[^0-9A-Za-z]','','g') =
                 regexp_replace(coalesce(nullif(i.tax_number,''),i.sgk_no),'[^0-9A-Za-z]','','g')
           order by c.updated_at desc nulls last limit 1))=p_company
        and (a.start_date is null or a.start_date<=timezone('Europe/Istanbul',now())::date)
        and (a.end_date is null or a.end_date>=timezone('Europe/Istanbul',now())::date)
    )
  )
$$;

drop policy if exists "Company reads respect specialist assignments" on public.companies;
create policy "Company reads respect specialist assignments"
on public.companies as restrictive for select to authenticated
using (
  (organization_id is null and user_id=auth.uid())
  or (
    organization_id is not null
    and public.mobile_can_access_canonical_company(id,organization_id)
  )
);

drop policy if exists "ISG-KATIP reads respect specialist assignments" on public.isgkatip_companies;
create policy "ISG-KATIP reads respect specialist assignments"
on public.isgkatip_companies as restrictive for select to authenticated
using (public.mobile_can_access_isgkatip_company(id,org_id));

revoke all on function public.mobile_has_specialist_company_scope(uuid) from public,anon;
revoke all on function public.mobile_can_access_isgkatip_company(uuid,uuid) from public,anon;
revoke all on function public.mobile_can_access_canonical_company(uuid,uuid) from public,anon;
grant execute on function public.mobile_has_specialist_company_scope(uuid) to authenticated;
grant execute on function public.mobile_can_access_isgkatip_company(uuid,uuid) to authenticated;
grant execute on function public.mobile_can_access_canonical_company(uuid,uuid) to authenticated;

commit;
