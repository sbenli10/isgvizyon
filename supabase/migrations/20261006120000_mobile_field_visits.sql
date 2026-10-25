begin;

alter table public.osgb_field_visits
  add column if not exists version integer not null default 1,
  add column if not exists client_mutation_id uuid,
  add column if not exists preparation_notes text,
  add column if not exists contact_person text,
  add column if not exists completion_actions text,
  add column if not exists follow_up_at timestamptz,
  add column if not exists check_in_accuracy_m numeric(10,2),
  add column if not exists check_out_accuracy_m numeric(10,2),
  add column if not exists check_in_client_at timestamptz,
  add column if not exists check_out_client_at timestamptz;

create unique index if not exists idx_osgb_visit_mobile_mutation
  on public.osgb_field_visits(organization_id,client_mutation_id)
  where client_mutation_id is not null;

alter table public.osgb_tasks add column if not exists version integer not null default 1;

create table if not exists public.osgb_visit_activity_logs(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  visit_id uuid not null references public.osgb_field_visits(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  action_type text not null,
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_osgb_visit_activity_visit on public.osgb_visit_activity_logs(visit_id,created_at desc);
alter table public.osgb_visit_activity_logs enable row level security;
create policy "Active workspace members view visit activity" on public.osgb_visit_activity_logs for select to authenticated using(public.is_active_workspace_member(organization_id));
revoke insert,update,delete on public.osgb_visit_activity_logs from authenticated;
grant select on public.osgb_visit_activity_logs to authenticated;

create table if not exists public.osgb_mobile_visit_events(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  visit_id uuid not null references public.osgb_field_visits(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  event_type text not null,
  client_mutation_id uuid not null,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(organization_id,event_type,client_mutation_id)
);
alter table public.osgb_mobile_visit_events enable row level security;
create policy "Users view own visit workflow events" on public.osgb_mobile_visit_events for select to authenticated using(actor_id=auth.uid() and public.is_active_workspace_member(organization_id));
revoke insert,update,delete on public.osgb_mobile_visit_events from authenticated;
grant select on public.osgb_mobile_visit_events to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('osgb-visit-evidence','osgb-visit-evidence',false,5242880,array['image/jpeg'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg'];

drop policy if exists "Mobile visit evidence upload" on storage.objects;
create policy "Mobile visit evidence upload" on storage.objects for insert to authenticated with check(
  bucket_id='osgb-visit-evidence'
  and split_part(name,'/',1)=public.get_active_workspace_id()::text
  and split_part(name,'/',2)=auth.uid()::text
  and public.is_active_workspace_member(public.get_active_workspace_id())
);
drop policy if exists "Mobile visit evidence read" on storage.objects;
create policy "Mobile visit evidence read" on storage.objects for select to authenticated using(
  bucket_id='osgb-visit-evidence'
  and public.is_active_workspace_member((split_part(name,'/',1))::uuid)
);
drop policy if exists "Mobile visit evidence cleanup" on storage.objects;
create policy "Mobile visit evidence cleanup" on storage.objects for delete to authenticated using(
  bucket_id='osgb-visit-evidence'
  and split_part(name,'/',1)=public.get_active_workspace_id()::text
  and split_part(name,'/',2)=auth.uid()::text
);

create or replace function public.mobile_osgb_role(p_org uuid)
returns text language sql stable security definer set search_path=public as $$
  select coalesce(
    (select om.role from public.organization_members om where om.organization_id=p_org and om.user_id=auth.uid() and om.status='active' limit 1),
    (select p.role from public.profiles p where p.id=auth.uid() and p.organization_id=p_org and coalesce(p.is_active,true) limit 1)
  )
$$;
create or replace function public.mobile_osgb_manager(p_org uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select public.mobile_osgb_role(p_org) in ('owner','admin','operations_manager','coordinator','inspector','staff')
    or exists(select 1 from public.profiles p where p.id=auth.uid() and p.organization_id=p_org and coalesce(p.is_active,true) and lower(coalesce(p.role,'')) in ('owner','admin','operations_manager','coordinator','inspector','staff'))
$$;
create or replace function public.mobile_visit_assigned(p_visit uuid,p_user uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.osgb_field_visits v where v.id=p_visit and (v.coordinator_profile_id=p_user or exists(select 1 from public.osgb_visit_personnel vp where vp.visit_id=v.id and vp.profile_id=p_user)))
$$;
create or replace function public.mobile_osgb_feature_allowed(p_org uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select allowed from public.check_feature_access_for_org(p_org,'osgb.access') limit 1),false)
$$;

create or replace function public.list_mobile_field_visits(p_search text default null,p_status text default null,p_company_id uuid default null,p_from timestamptz default null,p_to timestamptz default null,p_offset integer default 0,p_limit integer default 20)
returns table(id uuid,company_id uuid,company_name text,visit_type text,visit_status text,planned_start_at timestamptz,planned_end_at timestamptz,actual_start_at timestamptz,actual_end_at timestamptz,visit_address text,coordinator_profile_id uuid,service_summary text,next_action_summary text,version integer,total_count bigint)
language sql stable security definer set search_path=public as $$
  select v.id,v.company_id,c.company_name,v.visit_type::text,v.visit_status::text,v.planned_start_at,v.planned_end_at,v.actual_start_at,v.actual_end_at,v.visit_address,v.coordinator_profile_id,v.service_summary,v.next_action_summary,v.version,count(*) over()
  from public.osgb_field_visits v join public.isgkatip_companies c on c.id=v.company_id and c.org_id=v.organization_id and c.is_deleted=false and c.is_osgb_managed=true
  where v.organization_id=public.get_active_workspace_id() and public.is_active_workspace_member(v.organization_id) and public.mobile_osgb_feature_allowed(v.organization_id)
    and (public.mobile_osgb_manager(v.organization_id) or public.mobile_visit_assigned(v.id,auth.uid()) or v.created_by=auth.uid())
    and (nullif(btrim(coalesce(p_search,'')),'') is null or c.company_name ilike '%'||btrim(p_search)||'%' or coalesce(v.service_summary,'') ilike '%'||btrim(p_search)||'%')
    and (p_status is null or v.visit_status::text=p_status) and (p_company_id is null or v.company_id=p_company_id)
    and (p_from is null or v.planned_start_at>=p_from) and (p_to is null or v.planned_start_at<=p_to)
  order by v.planned_start_at desc offset greatest(coalesce(p_offset,0),0) limit least(greatest(coalesce(p_limit,20),1),50)
$$;

create or replace function public.list_mobile_field_tasks(p_search text default null,p_status text default null,p_company_id uuid default null,p_from date default null,p_to date default null,p_offset integer default 0,p_limit integer default 20)
returns table(id uuid,company_id uuid,company_name text,title text,description text,priority text,status text,assigned_profile_id uuid,assigned_to text,due_date date,source text,related_visit_id uuid,created_by uuid,creator_name text,version integer,total_count bigint)
language sql stable security definer set search_path=public as $$
  select t.id,t.company_id,c.company_name,t.title,t.description,t.priority,t.status,t.assigned_profile_id,t.assigned_to,t.due_date,t.source,t.related_visit_id,t.created_by,p.full_name,t.version,count(*) over()
  from public.osgb_tasks t left join public.isgkatip_companies c on c.id=t.company_id and c.org_id=t.organization_id left join public.profiles p on p.id=t.created_by
  where t.organization_id=public.get_active_workspace_id() and public.is_active_workspace_member(t.organization_id) and public.mobile_osgb_feature_allowed(t.organization_id)
    and (t.assigned_profile_id=auth.uid() or t.created_by=auth.uid() or public.mobile_osgb_manager(t.organization_id))
    and (nullif(btrim(coalesce(p_search,'')),'') is null or t.title ilike '%'||btrim(p_search)||'%' or coalesce(t.description,'') ilike '%'||btrim(p_search)||'%')
    and (p_status is null or t.status=p_status) and (p_company_id is null or t.company_id=p_company_id)
    and (p_from is null or t.due_date>=p_from) and (p_to is null or t.due_date<=p_to)
  order by t.due_date nulls last,t.created_at desc offset greatest(coalesce(p_offset,0),0) limit least(greatest(coalesce(p_limit,20),1),50)
$$;

create or replace function public.get_mobile_field_dashboard()
returns jsonb language sql stable security definer set search_path=public as $$
  with scoped_visits as(select v.* from public.osgb_field_visits v where v.organization_id=public.get_active_workspace_id() and (public.mobile_osgb_manager(v.organization_id) or public.mobile_visit_assigned(v.id,auth.uid()) or v.created_by=auth.uid())),scoped_tasks as(select t.* from public.osgb_tasks t where t.organization_id=public.get_active_workspace_id() and (t.assigned_profile_id=auth.uid() or t.created_by=auth.uid() or public.mobile_osgb_manager(t.organization_id)))
  select jsonb_build_object('todayTasks',(select count(*) from scoped_tasks where due_date=timezone('Europe/Istanbul',now())::date and status not in('completed','cancelled')),'upcomingVisits',(select count(*) from scoped_visits where planned_start_at>=now() and visit_status='planned'),'overdueTasks',(select count(*) from scoped_tasks where due_date<timezone('Europe/Istanbul',now())::date and status not in('completed','cancelled')),'activeVisitId',(select id from scoped_visits where visit_status='in_progress' order by actual_start_at desc limit 1),'recentCompletedVisits',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'completedAt',actual_end_at) order by actual_end_at desc),'[]'::jsonb) from(select id,actual_end_at from scoped_visits where visit_status='completed' order by actual_end_at desc limit 3)x))
  where public.is_active_workspace_member(public.get_active_workspace_id()) and public.mobile_osgb_feature_allowed(public.get_active_workspace_id())
$$;

create or replace function public.get_mobile_field_visit(p_visit_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_org uuid:=public.get_active_workspace_id();v_visit public.osgb_field_visits%rowtype;v_company text;v_can_act boolean;
begin
  select v.* into v_visit from public.osgb_field_visits v where v.id=p_visit_id and v.organization_id=v_org and (public.mobile_osgb_manager(v_org) or public.mobile_visit_assigned(v.id,auth.uid()) or v.created_by=auth.uid());
  if not found or not public.is_active_workspace_member(v_org) then raise exception 'Visit not accessible';end if;
  select company_name into v_company from public.isgkatip_companies where id=v_visit.company_id and org_id=v_org and is_deleted=false and is_osgb_managed=true;
  v_can_act:=public.mobile_osgb_manager(v_org) or public.mobile_visit_assigned(v_visit.id,auth.uid());
  return to_jsonb(v_visit)||jsonb_build_object('company_name',v_company,'can_start',v_can_act and v_visit.visit_status='planned','can_complete',v_can_act and v_visit.visit_status='in_progress','can_cancel',public.mobile_osgb_manager(v_org) and v_visit.visit_status='planned','evidence',(select coalesce(jsonb_agg(to_jsonb(e) order by e.captured_at),'[]'::jsonb) from public.osgb_visit_evidence e where e.visit_id=v_visit.id),'activity',(select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]'::jsonb) from public.osgb_visit_activity_logs a where a.visit_id=v_visit.id));
end $$;

create or replace function public.create_mobile_field_visit(p_company_id uuid,p_visit_type public.osgb_service_event_type,p_planned_start_at timestamptz,p_planned_end_at timestamptz,p_visit_address text,p_contact_person text,p_preparation_notes text,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_id uuid;v_result jsonb;
begin
  if v_user is null or p_client_mutation_id is null then raise exception 'Authentication and mutation id required';end if;perform pg_advisory_xact_lock(hashtextextended('visit-create:'||p_client_mutation_id::text,0));
  select result into v_result from public.osgb_mobile_visit_events where organization_id=v_org and event_type='created' and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;
  if not public.is_active_workspace_member(v_org) or not public.mobile_osgb_feature_allowed(v_org) or not public.mobile_osgb_manager(v_org) then raise exception 'Operation permission required';end if;
  if p_planned_start_at<=now() or (p_planned_end_at is not null and p_planned_end_at<=p_planned_start_at) then raise exception 'Planned time is invalid';end if;
  if not exists(select 1 from public.isgkatip_companies c where c.id=p_company_id and c.org_id=v_org and c.is_deleted=false and c.is_osgb_managed=true) then raise exception 'Company is not accessible';end if;
  if exists(select 1 from public.osgb_field_visits v where v.organization_id=v_org and v.company_id=p_company_id and v.coordinator_profile_id=v_user and v.visit_status in('planned','in_progress') and tstzrange(v.planned_start_at,coalesce(v.planned_end_at,v.planned_start_at+interval '1 hour'),'[)') && tstzrange(p_planned_start_at,coalesce(p_planned_end_at,p_planned_start_at+interval '1 hour'),'[)')) then raise exception 'Visit time conflicts with an existing visit';end if;
  insert into public.osgb_field_visits(organization_id,company_id,visit_type,visit_status,planned_start_at,planned_end_at,visit_address,coordinator_profile_id,preparation_notes,contact_person,created_by,client_mutation_id) values(v_org,p_company_id,p_visit_type,'planned',p_planned_start_at,p_planned_end_at,nullif(btrim(coalesce(p_visit_address,'')),''),v_user,nullif(btrim(coalesce(p_preparation_notes,'')),''),nullif(btrim(coalesce(p_contact_person,'')),''),v_user,p_client_mutation_id) returning id into v_id;
  insert into public.osgb_visit_activity_logs(organization_id,visit_id,actor_id,action_type,description) values(v_org,v_id,v_user,'created','Mobil ziyaret planlandı.');
  v_result:=jsonb_build_object('visitId',v_id,'status','planned','version',1);insert into public.osgb_mobile_visit_events(organization_id,visit_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_id,v_user,'created',p_client_mutation_id,v_result);return v_result;
end $$;

create or replace function public.start_mobile_field_visit(p_visit_id uuid,p_expected_version integer,p_lat numeric,p_lng numeric,p_accuracy_m numeric,p_client_recorded_at timestamptz,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_visit public.osgb_field_visits%rowtype;v_result jsonb;v_version integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('visit-start:'||p_client_mutation_id::text,0));select result into v_result from public.osgb_mobile_visit_events where organization_id=v_org and event_type='started' and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;
  select * into v_visit from public.osgb_field_visits where id=p_visit_id and organization_id=v_org for update;if not found or not public.is_active_workspace_member(v_org) or not public.mobile_osgb_feature_allowed(v_org) then raise exception 'Visit not accessible';end if;
  if not(public.mobile_osgb_manager(v_org) or public.mobile_visit_assigned(v_visit.id,v_user)) then raise exception 'Visit assignment required';end if;if v_visit.visit_status<>'planned' or v_visit.version<>p_expected_version then raise exception 'Invalid state or version conflict';end if;
  if exists(select 1 from public.osgb_field_visits where organization_id=v_org and visit_status='in_progress' and id<>v_visit.id and (coordinator_profile_id=v_user or public.mobile_visit_assigned(id,v_user))) then raise exception 'Another active visit exists';end if;
  if (p_lat is null)<>(p_lng is null) or p_lat not between -90 and 90 or p_lng not between -180 and 180 or (p_accuracy_m is not null and p_accuracy_m<=0) then raise exception 'Location data is invalid';end if;
  update public.osgb_field_visits set visit_status='in_progress',actual_start_at=now(),check_in_lat=p_lat,check_in_lng=p_lng,check_in_accuracy_m=p_accuracy_m,check_in_client_at=p_client_recorded_at,version=version+1,updated_at=now() where id=v_visit.id returning version into v_version;
  insert into public.osgb_visit_activity_logs(organization_id,visit_id,actor_id,action_type,description,metadata) values(v_org,v_visit.id,v_user,'started','Ziyaret başlatıldı.',jsonb_build_object('hasLocation',p_lat is not null,'accuracyMeters',p_accuracy_m));
  v_result:=jsonb_build_object('visitId',v_visit.id,'status','in_progress','version',v_version,'startedAt',now());insert into public.osgb_mobile_visit_events(organization_id,visit_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_visit.id,v_user,'started',p_client_mutation_id,v_result);return v_result;
end $$;

create or replace function public.complete_mobile_field_visit(p_visit_id uuid,p_expected_version integer,p_service_summary text,p_completion_actions text,p_next_actions text,p_contact_person text,p_follow_up_at timestamptz,p_lat numeric,p_lng numeric,p_accuracy_m numeric,p_client_recorded_at timestamptz,p_evidence_paths text[],p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public,storage as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_visit public.osgb_field_visits%rowtype;v_result jsonb;v_version integer;v_path text;v_obj storage.objects%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('visit-complete:'||p_client_mutation_id::text,0));select result into v_result from public.osgb_mobile_visit_events where organization_id=v_org and event_type='completed' and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;
  select * into v_visit from public.osgb_field_visits where id=p_visit_id and organization_id=v_org for update;if not found or not public.is_active_workspace_member(v_org) then raise exception 'Visit not accessible';end if;
  if not(public.mobile_osgb_manager(v_org) or public.mobile_visit_assigned(v_visit.id,v_user)) then raise exception 'Visit assignment required';end if;if v_visit.visit_status<>'in_progress' or v_visit.version<>p_expected_version then raise exception 'Invalid state or version conflict';end if;if nullif(btrim(coalesce(p_service_summary,'')),'') is null or nullif(btrim(coalesce(p_completion_actions,'')),'') is null then raise exception 'Visit summary and actions are required';end if;
  if coalesce(array_length(p_evidence_paths,1),0)>4 then raise exception 'Evidence count limit exceeded';end if;
  foreach v_path in array coalesce(p_evidence_paths,array[]::text[]) loop select * into v_obj from storage.objects where bucket_id='osgb-visit-evidence' and name=v_path and split_part(name,'/',1)=v_org::text and split_part(name,'/',2)=v_user::text and split_part(name,'/',3)=p_client_mutation_id::text;if not found or lower(coalesce(v_obj.metadata->>'mimetype',''))<>'image/jpeg' or coalesce((v_obj.metadata->>'size')::bigint,0) not between 1 and 5242880 then raise exception 'Evidence path or metadata is invalid';end if;insert into public.osgb_visit_evidence(visit_id,organization_id,evidence_type,title,file_url,payload,captured_by) values(v_visit.id,v_org,'photo','Mobil ziyaret kanıtı','storage://osgb-visit-evidence/'||v_path,jsonb_build_object('mimeType','image/jpeg','sizeBytes',(v_obj.metadata->>'size')::bigint),v_user);end loop;
  update public.osgb_field_visits set visit_status='completed',actual_end_at=now(),service_summary=btrim(p_service_summary),completion_actions=btrim(p_completion_actions),next_action_summary=nullif(btrim(coalesce(p_next_actions,'')),''),contact_person=coalesce(nullif(btrim(coalesce(p_contact_person,'')),''),contact_person),follow_up_at=p_follow_up_at,check_out_lat=p_lat,check_out_lng=p_lng,check_out_accuracy_m=p_accuracy_m,check_out_client_at=p_client_recorded_at,version=version+1,updated_at=now() where id=v_visit.id returning version into v_version;
  insert into public.osgb_visit_activity_logs(organization_id,visit_id,actor_id,action_type,description,metadata) values(v_org,v_visit.id,v_user,'completed','Ziyaret tamamlandı.',jsonb_build_object('evidenceCount',coalesce(array_length(p_evidence_paths,1),0),'hasLocation',p_lat is not null));
  v_result:=jsonb_build_object('visitId',v_visit.id,'status','completed','version',v_version,'completedAt',now());insert into public.osgb_mobile_visit_events(organization_id,visit_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_visit.id,v_user,'completed',p_client_mutation_id,v_result);return v_result;
end $$;

create or replace function public.cancel_mobile_field_visit(p_visit_id uuid,p_expected_version integer,p_reason text,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_visit public.osgb_field_visits%rowtype;v_result jsonb;v_version integer;
begin perform pg_advisory_xact_lock(hashtextextended('visit-cancel:'||p_client_mutation_id::text,0));select result into v_result from public.osgb_mobile_visit_events where organization_id=v_org and event_type='cancelled' and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;select * into v_visit from public.osgb_field_visits where id=p_visit_id and organization_id=v_org for update;if not found or not public.mobile_osgb_manager(v_org) then raise exception 'Manager permission required';end if;if v_visit.visit_status<>'planned' or v_visit.version<>p_expected_version or nullif(btrim(coalesce(p_reason,'')),'') is null then raise exception 'Invalid state, version, or reason';end if;update public.osgb_field_visits set visit_status='cancelled',version=version+1,updated_at=now() where id=v_visit.id returning version into v_version;insert into public.osgb_visit_activity_logs(organization_id,visit_id,actor_id,action_type,description) values(v_org,v_visit.id,v_user,'cancelled',btrim(p_reason));v_result:=jsonb_build_object('visitId',v_visit.id,'status','cancelled','version',v_version);insert into public.osgb_mobile_visit_events(organization_id,visit_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_visit.id,v_user,'cancelled',p_client_mutation_id,v_result);return v_result;end $$;

create or replace function public.update_mobile_field_task_status(p_task_id uuid,p_status text,p_expected_version integer,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_task public.osgb_tasks%rowtype;v_result jsonb;v_version integer;
begin if p_status not in('in_progress','completed') then raise exception 'Task status is invalid';end if;perform pg_advisory_xact_lock(hashtextextended('task-status:'||p_client_mutation_id::text,0));select * into v_task from public.osgb_tasks where id=p_task_id and organization_id=v_org for update;if not found or not public.is_active_workspace_member(v_org) then raise exception 'Task not accessible';end if;if not(v_task.assigned_profile_id=v_user or v_task.created_by=v_user or public.mobile_osgb_manager(v_org)) then raise exception 'Task assignment required';end if;if v_task.version<>p_expected_version or (p_status='in_progress' and v_task.status<>'open') or (p_status='completed' and v_task.status not in('open','in_progress')) then raise exception 'Invalid state or version conflict';end if;update public.osgb_tasks set status=p_status,version=version+1,updated_at=now() where id=v_task.id returning version into v_version;return jsonb_build_object('taskId',v_task.id,'status',p_status,'version',v_version);end $$;

revoke all on function public.mobile_osgb_role(uuid),public.mobile_osgb_manager(uuid),public.mobile_visit_assigned(uuid,uuid),public.mobile_osgb_feature_allowed(uuid) from public,anon,authenticated;
revoke all on function public.list_mobile_field_visits(text,text,uuid,timestamptz,timestamptz,integer,integer),public.list_mobile_field_tasks(text,text,uuid,date,date,integer,integer),public.get_mobile_field_dashboard(),public.get_mobile_field_visit(uuid),public.create_mobile_field_visit(uuid,public.osgb_service_event_type,timestamptz,timestamptz,text,text,text,uuid),public.start_mobile_field_visit(uuid,integer,numeric,numeric,numeric,timestamptz,uuid),public.complete_mobile_field_visit(uuid,integer,text,text,text,text,timestamptz,numeric,numeric,numeric,timestamptz,text[],uuid),public.cancel_mobile_field_visit(uuid,integer,text,uuid),public.update_mobile_field_task_status(uuid,text,integer,uuid) from public,anon;
grant execute on function public.list_mobile_field_visits(text,text,uuid,timestamptz,timestamptz,integer,integer),public.list_mobile_field_tasks(text,text,uuid,date,date,integer,integer),public.get_mobile_field_dashboard(),public.get_mobile_field_visit(uuid),public.create_mobile_field_visit(uuid,public.osgb_service_event_type,timestamptz,timestamptz,text,text,text,uuid),public.start_mobile_field_visit(uuid,integer,numeric,numeric,numeric,timestamptz,uuid),public.complete_mobile_field_visit(uuid,integer,text,text,text,text,timestamptz,numeric,numeric,numeric,timestamptz,text[],uuid),public.cancel_mobile_field_visit(uuid,integer,text,uuid),public.update_mobile_field_task_status(uuid,text,integer,uuid) to authenticated;

commit;
