begin;

create or replace function public.get_mobile_specialist_work_desk(
  p_company_offset integer default 0,
  p_company_limit integer default 8
) returns jsonb
language sql
stable
security definer
set search_path = public
as $$
with context as (
  select auth.uid() as user_id, public.get_active_workspace_id() as organization_id,
    timezone('Europe/Istanbul',now())::date as today
),
assigned as (
  select distinct c.id,c.company_name,c.service_receiver_city,
    canonical.id as canonical_company_id
  from context x
  join public.osgb_personnel p on p.user_id=x.user_id and p.organization_id=x.organization_id
    and p.role='igu' and p.is_active=true
  join public.osgb_assignments a on a.personnel_id=p.id and a.user_id=x.user_id
    and a.organization_id=x.organization_id and a.assigned_role='igu' and a.status='active'
    and (a.start_date is null or a.start_date<=x.today)
    and (a.end_date is null or a.end_date>=x.today)
  join public.isgkatip_companies c on c.id=a.company_id and c.org_id=x.organization_id
    and coalesce(c.is_deleted,false)=false and c.is_osgb_managed=true
  left join lateral (
    select company.id from public.companies company
    where company.organization_id=x.organization_id and coalesce(company.is_active,true)
      and (company.tax_number=c.sgk_no or company.id::text=c.sgk_no)
    order by company.updated_at desc nulls last limit 1
  ) canonical on true
),
tasks as (
  select t.id,'task'::text kind,t.title,t.company_id,c.company_name,t.due_date::timestamptz due_at,t.status,t.priority
  from context x join public.osgb_tasks t on t.organization_id=x.organization_id
  join assigned c on c.id=t.company_id
  where t.assigned_profile_id=x.user_id and t.status not in('completed','cancelled')
),
visits as (
  select v.id,'visit'::text kind,(v.visit_type::text||' ziyareti') title,v.company_id,c.company_name,v.planned_start_at due_at,v.visit_status::text status,null::text priority
  from context x join public.osgb_field_visits v on v.organization_id=x.organization_id
  join assigned c on c.id=v.company_id
  where v.visit_status in('planned','in_progress') and public.mobile_visit_assigned(v.id,x.user_id)
),
capas as (
  select cr.id,'capa'::text kind,cr.non_conformity title,c.id company_id,c.company_name,cr.deadline::timestamptz due_at,coalesce(cr.status,'Açık') status,cr.priority
  from context x join public.capa_records cr on cr.org_id=x.organization_id and cr.assigned_user_id=x.user_id
  join assigned c on c.canonical_company_id=cr.company_id
  where coalesce(cr.status,'Açık') not in('Tamamlandı','İptal')
),
active_inspections as (
  select i.id,'inspection'::text kind,coalesce(i.inspection_number,i.location_name,'Denetim') title,c.id company_id,c.company_name,
    coalesce(i.inspection_date,x.today)::timestamptz due_at,i.status,coalesce(i.risk_level,'low') priority
  from context x join public.inspections i on i.org_id=x.organization_id and i.user_id=x.user_id
  join assigned c on c.canonical_company_id=i.company_id
  where i.status in('draft','in_progress')
),
incident_followups as (
  select r.id,'incident_action'::text kind,a.action_title title,r.company_id,c.company_name,a.due_date::timestamptz due_at,a.status,a.priority
  from context x join public.incident_actions a on a.organization_id=x.organization_id and a.assigned_user_id=x.user_id
  join public.incident_reports r on r.id=a.report_id and r.organization_id=x.organization_id
  join assigned c on c.id=r.company_id
  where a.status in('open','in_progress') and public.mobile_incident_can_view(r.id)
),
all_work as (
  select * from tasks union all select * from visits union all select * from capas union all select * from active_inspections union all select * from incident_followups
),
today_rows as (
  select w.* from all_work w,context x where timezone('Europe/Istanbul',w.due_at)::date=x.today
  order by w.due_at nulls last limit 12
),
upcoming_rows as (
  select w.* from all_work w,context x where timezone('Europe/Istanbul',w.due_at)::date>x.today and timezone('Europe/Istanbul',w.due_at)::date<=x.today+7
  order by w.due_at limit 10
),
overdue_rows as (
  select w.* from all_work w,context x where timezone('Europe/Istanbul',w.due_at)::date<x.today
  order by w.due_at limit 10
),
company_rows as (
  select a.id,a.canonical_company_id,a.company_name,a.service_receiver_city,
    (select count(*) from all_work w,context x where w.company_id=a.id and timezone('Europe/Istanbul',w.due_at)::date=x.today)::integer today_count,
    (select count(*) from capas c where c.company_id=a.id)::integer open_capa_count,
    (select count(*) from public.risk_assessments ra join public.risk_items ri on ri.assessment_id=ra.id
      where ra.org_id=(select organization_id from context) and ra.company_id=a.canonical_company_id
        and coalesce(ra.is_deleted,false)=false and ri.status='open' and ri.risk_class_1 in('Çok Yüksek','Yüksek'))::integer critical_risk_count,
    (select min(w.due_at) from all_work w,context x where w.company_id=a.id and timezone('Europe/Istanbul',w.due_at)::date>=x.today) next_action_at
  from assigned a order by a.company_name
  offset greatest(coalesce(p_company_offset,0),0)
  limit least(greatest(coalesce(p_company_limit,8),1),20)
)
select jsonb_build_object(
  'serverNow',now(),'serverDate',x.today,
  'metrics',jsonb_build_object(
    'todayTasks',(select count(*) from tasks t where timezone('Europe/Istanbul',t.due_at)::date=x.today),
    'todayVisits',(select count(*) from visits v where timezone('Europe/Istanbul',v.due_at)::date=x.today),
    'upcomingCapas',(select count(*) from capas c where timezone('Europe/Istanbul',c.due_at)::date between x.today and x.today+7),
    'activeInspections',(select count(*) from active_inspections)
  ),
  'today',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'title',r.title,'companyId',r.company_id,'companyName',r.company_name,'dueAt',r.due_at,'status',r.status,'priority',r.priority) order by r.due_at),'[]'::jsonb) from today_rows r),
  'upcoming',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'title',r.title,'companyId',r.company_id,'companyName',r.company_name,'dueAt',r.due_at,'status',r.status,'priority',r.priority) order by r.due_at),'[]'::jsonb) from upcoming_rows r),
  'overdue',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'title',r.title,'companyId',r.company_id,'companyName',r.company_name,'dueAt',r.due_at,'status',r.status,'priority',r.priority) order by r.due_at),'[]'::jsonb) from overdue_rows r),
  'companies',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'canonicalCompanyId',r.canonical_company_id,'name',r.company_name,'city',r.service_receiver_city,'todayCount',r.today_count,'openCapaCount',r.open_capa_count,'criticalRiskCount',r.critical_risk_count,'nextActionAt',r.next_action_at) order by r.company_name),'[]'::jsonb) from company_rows r),
  'companyTotal',(select count(*) from assigned)
)
from context x
where x.user_id is not null
  and x.organization_id is not null
  and public.is_active_workspace_member(x.organization_id)
  and exists(select 1 from public.profiles p where p.id=x.user_id and coalesce(p.is_active,true));
$$;

revoke all on function public.get_mobile_specialist_work_desk(integer,integer) from public,anon;
grant execute on function public.get_mobile_specialist_work_desk(integer,integer) to authenticated;

commit;
