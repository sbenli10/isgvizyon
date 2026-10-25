begin;

alter table public.incident_reports
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade,
  add column if not exists incident_number text,
  add column if not exists client_mutation_id uuid,
  add column if not exists affected_employee_id uuid references public.osgb_company_employees(id) on delete set null,
  add column if not exists assigned_profile_id uuid references public.profiles(id) on delete set null,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_accuracy_m double precision,
  add column if not exists dangerous_condition text,
  add column if not exists possible_outcome text;

update public.incident_reports report
set organization_id = coalesce(
  (select company.org_id from public.isgkatip_companies company where company.id=report.company_id),
  (select profile.organization_id from public.profiles profile where profile.id=report.user_id)
)
where report.organization_id is null;

create unique index if not exists uq_incident_reports_org_mutation
  on public.incident_reports(organization_id, client_mutation_id)
  where organization_id is not null and client_mutation_id is not null;
create unique index if not exists uq_incident_reports_number
  on public.incident_reports(incident_number)
  where incident_number is not null;
create index if not exists idx_incident_reports_org_date
  on public.incident_reports(organization_id, incident_date desc, id);

alter table public.incident_attachments
  add column if not exists category text not null default 'document'
    check (category in ('photo', 'document'));

create table if not exists public.incident_health_details (
  report_id uuid primary key references public.incident_reports(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  injury_present boolean not null default false,
  first_aid_provided boolean not null default false,
  transferred_to_health_facility boolean not null default false,
  incapacity_known boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.incident_witnesses (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.incident_reports(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid references public.osgb_company_employees(id) on delete set null,
  display_name text not null,
  statement text,
  created_at timestamptz not null default now()
);

create table if not exists public.incident_activity_logs (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.incident_reports(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.incident_notification_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.incident_reports(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null,
  notification_id uuid references public.notifications(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(recipient_id, event_key)
);

create index if not exists idx_incident_witnesses_report on public.incident_witnesses(report_id);
create index if not exists idx_incident_activity_report on public.incident_activity_logs(report_id, created_at desc);
alter table public.incident_health_details enable row level security;
alter table public.incident_witnesses enable row level security;
alter table public.incident_activity_logs enable row level security;
alter table public.incident_notification_events enable row level security;

create or replace function public.mobile_incident_role(p_org uuid)
returns text language sql stable security definer set search_path=public as $$
  select lower(coalesce(p.role, '')) from public.profiles p
  where p.id = auth.uid() and p.organization_id = p_org and coalesce(p.is_active, true) = true
$$;

create or replace function public.mobile_incident_member(p_org uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles p where p.id=auth.uid() and p.organization_id=p_org and coalesce(p.is_active,true)=true)
$$;

create or replace function public.mobile_incident_private_reader(p_org uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select public.mobile_incident_role(p_org) = any(array['owner','admin','operations_manager','inspector'])
$$;

revoke all on function public.mobile_incident_role(uuid) from public, anon;
revoke all on function public.mobile_incident_member(uuid) from public, anon;
revoke all on function public.mobile_incident_private_reader(uuid) from public, anon;
grant execute on function public.mobile_incident_role(uuid), public.mobile_incident_member(uuid), public.mobile_incident_private_reader(uuid) to authenticated;

drop policy if exists "Mobile incident organization scope" on public.incident_reports;
create policy "Mobile incident organization scope" on public.incident_reports as restrictive for all to authenticated
using ((organization_id is null and user_id=auth.uid()) or public.mobile_incident_member(organization_id))
with check ((organization_id is null and user_id=auth.uid()) or public.mobile_incident_member(organization_id));

drop policy if exists "Mobile incident attachment scope" on public.incident_attachments;
create policy "Mobile incident attachment scope" on public.incident_attachments as restrictive for all to authenticated
using (exists(select 1 from public.incident_reports report where report.id=report_id and ((report.organization_id is null and report.user_id=auth.uid()) or public.mobile_incident_member(report.organization_id))))
with check (exists(select 1 from public.incident_reports report where report.id=report_id and ((report.organization_id is null and report.user_id=auth.uid()) or public.mobile_incident_member(report.organization_id))));

create policy "Incident health authorized read" on public.incident_health_details for select to authenticated using (public.mobile_incident_private_reader(organization_id));
create policy "Incident witnesses authorized read" on public.incident_witnesses for select to authenticated using (public.mobile_incident_private_reader(organization_id) or exists(select 1 from public.incident_reports r where r.id=report_id and r.user_id=auth.uid()));
create policy "Incident activity member read" on public.incident_activity_logs for select to authenticated using (public.mobile_incident_member(organization_id));

drop policy if exists "Mobile incident storage scope" on storage.objects;
create policy "Mobile incident storage scope" on storage.objects as restrictive for all to authenticated
using (bucket_id <> 'incident-files' or (auth.uid()::text=(storage.foldername(name))[1]) or (public.mobile_incident_member(nullif((storage.foldername(name))[1],'')::uuid) and auth.uid()::text=(storage.foldername(name))[2]))
with check (bucket_id <> 'incident-files' or (auth.uid()::text=(storage.foldername(name))[1]) or (public.mobile_incident_member(nullif((storage.foldername(name))[1],'')::uuid) and auth.uid()::text=(storage.foldername(name))[2]));

create or replace function public.list_mobile_incident_employees(p_company_id uuid)
returns table(id uuid,full_name text,job_title text,department text)
language plpgsql security definer set search_path=public as $$
declare v_org uuid;
begin
  select p.organization_id into v_org from public.profiles p where p.id=auth.uid() and coalesce(p.is_active,true)=true;
  if v_org is null or not exists(select 1 from public.isgkatip_companies c where c.id=p_company_id and c.org_id=v_org and coalesce(c.is_deleted,false)=false and coalesce(c.is_osgb_managed,false)=true) then raise exception 'forbidden' using errcode='42501'; end if;
  return query select e.id,e.full_name,e.job_title,e.department from public.osgb_company_employees e where e.organization_id=v_org and e.company_id=p_company_id and e.is_active=true order by e.full_name limit 200;
end $$;

create or replace function public.list_mobile_incidents(p_search text default null,p_type text default null,p_status text default null,p_company_id uuid default null,p_from date default null,p_to date default null,p_offset integer default 0,p_limit integer default 20)
returns table(id uuid,incident_number text,incident_type text,title text,company_id uuid,company_name text,incident_date timestamptz,severity text,status text,affected_person_summary text,responsible_name text,requires_notification boolean,official_notification_status text,next_action_at date,total_count bigint)
language plpgsql security definer set search_path=public as $$
declare v_org uuid;v_private boolean;
begin
  select p.organization_id into v_org from public.profiles p where p.id=auth.uid() and coalesce(p.is_active,true)=true;
  if v_org is null then raise exception 'membership_required' using errcode='42501'; end if;
  if p_type is not null and p_type not in ('work_accident','near_miss') then raise exception 'invalid_type' using errcode='22023'; end if;
  if p_status is not null and p_status not in ('open','investigating','action_required','closed') then raise exception 'invalid_status' using errcode='22023'; end if;
  v_private:=public.mobile_incident_private_reader(v_org);
  return query with filtered as (
    select r.*,c.company_name,owner.full_name responsible,
      case when v_private then coalesce(employee.full_name,r.affected_person) when r.affected_employee_id is not null or r.affected_person is not null then 'Kişi bilgisi kısıtlı' else null end affected_summary,
      (select min(a.due_date) from public.incident_actions a where a.report_id=r.id and a.status in ('open','in_progress')) next_due
    from public.incident_reports r join public.isgkatip_companies c on c.id=r.company_id
    left join public.profiles owner on owner.id=r.assigned_profile_id
    left join public.osgb_company_employees employee on employee.id=r.affected_employee_id
    where r.organization_id=v_org and c.org_id=v_org
      and (p_type is null or r.incident_type=p_type) and (p_status is null or r.status=p_status)
      and (p_company_id is null or r.company_id=p_company_id)
      and (p_from is null or r.incident_date>=p_from::timestamptz) and (p_to is null or r.incident_date<(p_to+1)::timestamptz)
      and (coalesce(trim(p_search),'')='' or r.incident_number ilike '%'||trim(p_search)||'%' or r.title ilike '%'||trim(p_search)||'%' or c.company_name ilike '%'||trim(p_search)||'%')
  ) select f.id,f.incident_number,f.incident_type,f.title,f.company_id,f.company_name,f.incident_date,f.severity,f.status,f.affected_summary,f.responsible,f.requires_notification,case when f.requires_notification then 'reminder_only' else 'not_required' end,f.next_due,count(*) over() from filtered f order by f.incident_date desc,f.id limit least(greatest(p_limit,1),50) offset greatest(p_offset,0);
end $$;

create or replace function public.get_mobile_incident(p_incident_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_org uuid;v_private boolean;v_result jsonb;
begin
  select p.organization_id into v_org from public.profiles p where p.id=auth.uid() and coalesce(p.is_active,true)=true;
  v_private:=public.mobile_incident_private_reader(v_org);
  select jsonb_build_object(
    'id',r.id,'incident_number',r.incident_number,'incident_type',r.incident_type,'title',r.title,'company_id',r.company_id,'company_name',c.company_name,'incident_date',r.incident_date,'severity',r.severity,'status',r.status,'description',r.description,'location',r.location,'immediate_action',r.immediate_action,'corrective_action',r.corrective_action,'reported_by',r.reported_by,'requires_notification',r.requires_notification,'official_notification_status',case when r.requires_notification then 'reminder_only' else 'not_required' end,'responsible_name',owner.full_name,'next_action_at',null,'total_count',1,
    'affected_person_summary',case when v_private then coalesce(employee.full_name,r.affected_person) when r.affected_employee_id is not null or r.affected_person is not null then 'Kişi bilgisi kısıtlı' else null end,
    'can_view_private',v_private,
    'health',case when v_private then (select to_jsonb(h)-'report_id'-'organization_id'-'created_by'-'created_at'-'updated_at' from public.incident_health_details h where h.report_id=r.id) else null end,
    'witnesses',case when v_private or r.user_id=auth.uid() then coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'display_name',w.display_name,'statement',w.statement) order by w.created_at) from public.incident_witnesses w where w.report_id=r.id),'[]'::jsonb) else '[]'::jsonb end,
    'attachments',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'file_name',a.file_name,'mime_type',a.mime_type,'file_size',a.file_size,'category',a.category,'storage_path',a.file_path) order by a.created_at) from public.incident_attachments a where a.report_id=r.id),'[]'::jsonb),
    'activity',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'event_type',l.event_type,'created_at',l.created_at,'actor_name',actor.full_name) order by l.created_at desc) from public.incident_activity_logs l left join public.profiles actor on actor.id=l.actor_id where l.report_id=r.id),'[]'::jsonb)
  ) into v_result from public.incident_reports r join public.isgkatip_companies c on c.id=r.company_id left join public.profiles owner on owner.id=r.assigned_profile_id left join public.osgb_company_employees employee on employee.id=r.affected_employee_id where r.id=p_incident_id and r.organization_id=v_org and c.org_id=v_org;
  return v_result;
end $$;

create or replace function public.create_mobile_incident(p_company_id uuid,p_incident_type text,p_title text,p_description text,p_incident_date timestamptz,p_location text default null,p_latitude double precision default null,p_longitude double precision default null,p_accuracy_m double precision default null,p_affected_employee_id uuid default null,p_affected_person text default null,p_witness_employee_ids uuid[] default '{}',p_witness_names text default null,p_dangerous_condition text default null,p_possible_outcome text default null,p_immediate_action text default null,p_corrective_action text default null,p_injury_present boolean default false,p_first_aid_provided boolean default false,p_transferred_to_health_facility boolean default false,p_incapacity_known boolean default false,p_file_paths text[] default '{}',p_client_mutation_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,storage as $$
declare v_org uuid;v_id uuid;v_number text;v_path text;v_employee record;v_name text;v_recipient uuid;v_event uuid;v_notification uuid;
begin
  if auth.uid() is null then raise exception 'unauthenticated' using errcode='28000'; end if;
  select p.organization_id into v_org from public.profiles p where p.id=auth.uid() and coalesce(p.is_active,true)=true;
  if v_org is null then raise exception 'membership_required' using errcode='42501'; end if;
  if p_client_mutation_id is null then raise exception 'client_mutation_id_required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_org::text||p_client_mutation_id::text,0));
  select r.id,r.incident_number into v_id,v_number from public.incident_reports r where r.organization_id=v_org and r.client_mutation_id=p_client_mutation_id;
  if v_id is not null then return jsonb_build_object('incidentId',v_id,'incidentNumber',v_number,'duplicate',true); end if;
  if p_incident_type not in ('work_accident','near_miss') then raise exception 'invalid_type' using errcode='22023'; end if;
  if p_incident_date>now()+interval '1 minute' then raise exception 'future_incident_date' using errcode='22023'; end if;
  if length(trim(coalesce(p_title,'')))<3 or length(trim(coalesce(p_description,'')))<10 then raise exception 'required_fields_missing' using errcode='22023'; end if;
  if p_incident_type='near_miss' and length(trim(coalesce(p_dangerous_condition,'')))<3 then raise exception 'dangerous_condition_required' using errcode='22023'; end if;
  if not exists(select 1 from public.isgkatip_companies c where c.id=p_company_id and c.org_id=v_org and coalesce(c.is_deleted,false)=false and coalesce(c.is_osgb_managed,false)=true) then raise exception 'company_forbidden' using errcode='42501'; end if;
  if p_affected_employee_id is not null and not exists(select 1 from public.osgb_company_employees e where e.id=p_affected_employee_id and e.organization_id=v_org and e.company_id=p_company_id and e.is_active=true) then raise exception 'employee_forbidden' using errcode='42501'; end if;
  if p_incident_type='work_accident' and p_affected_employee_id is null and length(trim(coalesce(p_affected_person,'')))<3 then raise exception 'affected_person_required' using errcode='22023'; end if;
  if coalesce(array_length(p_file_paths,1),0)>6 then raise exception 'file_count_exceeded' using errcode='22023'; end if;
  v_id:=gen_random_uuid();v_number:='OLY-'||to_char(now(),'YYYYMMDD')||'-'||upper(substr(replace(v_id::text,'-',''),1,8));
  insert into public.incident_reports(id,user_id,organization_id,company_id,incident_type,title,description,incident_date,location,latitude,longitude,location_accuracy_m,affected_employee_id,affected_person,severity,immediate_action,corrective_action,status,reported_by,witness_info,requires_notification,dangerous_condition,possible_outcome,incident_number,client_mutation_id)
  values(v_id,auth.uid(),v_org,p_company_id,p_incident_type,trim(p_title),trim(p_description),p_incident_date,nullif(trim(coalesce(p_location,'')),''),p_latitude,p_longitude,p_accuracy_m,p_affected_employee_id,nullif(trim(coalesce(p_affected_person,'')),''),'medium',nullif(trim(coalesce(p_immediate_action,'')),''),nullif(trim(coalesce(p_corrective_action,'')),''),'open',(select full_name from public.profiles where id=auth.uid()),nullif(trim(coalesce(p_witness_names,'')),''),p_incident_type='work_accident',nullif(trim(coalesce(p_dangerous_condition,'')),''),nullif(trim(coalesce(p_possible_outcome,'')),''),v_number,p_client_mutation_id);
  if p_incident_type='work_accident' then insert into public.incident_health_details(report_id,organization_id,injury_present,first_aid_provided,transferred_to_health_facility,incapacity_known,created_by) values(v_id,v_org,p_injury_present,p_first_aid_provided,p_transferred_to_health_facility,p_incapacity_known,auth.uid()); end if;
  for v_employee in select e.id,e.full_name from public.osgb_company_employees e where e.id=any(coalesce(p_witness_employee_ids,'{}')) and e.organization_id=v_org and e.company_id=p_company_id loop insert into public.incident_witnesses(report_id,organization_id,employee_id,display_name) values(v_id,v_org,v_employee.id,v_employee.full_name); end loop;
  if nullif(trim(coalesce(p_witness_names,'')),'') is not null then foreach v_name in array string_to_array(p_witness_names,',') loop if length(trim(v_name))>0 then insert into public.incident_witnesses(report_id,organization_id,display_name) values(v_id,v_org,left(trim(v_name),160)); end if; end loop; end if;
  foreach v_path in array coalesce(p_file_paths,'{}') loop
    if v_path !~ ('^'||v_org::text||'/'||auth.uid()::text||'/'||p_client_mutation_id::text||'/[0-9a-f-]+\.(jpg|pdf)$') then raise exception 'invalid_file_path' using errcode='22023'; end if;
    if not exists(select 1 from storage.objects o where o.bucket_id='incident-files' and o.name=v_path and lower(coalesce(o.metadata->>'mimetype','')) in ('image/jpeg','application/pdf') and coalesce((o.metadata->>'size')::bigint,0) between 1 and 5242880) then raise exception 'invalid_file' using errcode='22023'; end if;
    insert into public.incident_attachments(report_id,user_id,file_name,file_path,file_size,mime_type,category) select v_id,auth.uid(),split_part(v_path,'/',4),v_path,(o.metadata->>'size')::bigint,lower(o.metadata->>'mimetype'),case when lower(o.metadata->>'mimetype')='image/jpeg' then 'photo' else 'document' end from storage.objects o where o.bucket_id='incident-files' and o.name=v_path;
  end loop;
  insert into public.incident_activity_logs(report_id,organization_id,actor_id,event_type,metadata) values(v_id,v_org,auth.uid(),'initial_report_created',jsonb_build_object('incidentType',p_incident_type));
  for v_recipient in select p.id from public.profiles p where p.organization_id=v_org and p.id<>auth.uid() and coalesce(p.is_active,true)=true and lower(coalesce(p.role,''))=any(array['owner','admin','operations_manager','inspector']) loop
    insert into public.incident_notification_events(report_id,organization_id,recipient_id,event_key) values(v_id,v_org,v_recipient,'incident_created:'||v_id) on conflict do nothing returning id into v_event;
    if v_event is not null then insert into public.notifications(user_id,type,category,title,message,priority,related_id,related_table,action_label,action_url,metadata) values(v_recipient,'incident_report','osgb','Yeni olay bildirimi',case when p_incident_type='work_accident' then 'Yeni bir iş kazası ilk bildirimi kaydedildi.' else 'Yeni bir ramak kala bildirimi kaydedildi.' end,case when p_incident_type='work_accident' then 'high' else 'normal' end,v_id,'incident_reports','Olayı aç','/incidents',jsonb_build_object('incidentId',v_id,'organizationId',v_org,'eventKey','incident_created:'||v_id)) returning id into v_notification;update public.incident_notification_events set notification_id=v_notification where id=v_event;v_event:=null;end if;
  end loop;
  return jsonb_build_object('incidentId',v_id,'incidentNumber',v_number,'duplicate',false);
end $$;

revoke all on function public.list_mobile_incident_employees(uuid) from public,anon;
revoke all on function public.list_mobile_incidents(text,text,text,uuid,date,date,integer,integer) from public,anon;
revoke all on function public.get_mobile_incident(uuid) from public,anon;
revoke all on function public.create_mobile_incident(uuid,text,text,text,timestamptz,text,double precision,double precision,double precision,uuid,text,uuid[],text,text,text,text,text,boolean,boolean,boolean,boolean,text[],uuid) from public,anon;
grant execute on function public.list_mobile_incident_employees(uuid),public.list_mobile_incidents(text,text,text,uuid,date,date,integer,integer),public.get_mobile_incident(uuid),public.create_mobile_incident(uuid,text,text,text,timestamptz,text,double precision,double precision,double precision,uuid,text,uuid[],text,text,text,text,text,boolean,boolean,boolean,boolean,text[],uuid) to authenticated;

commit;
