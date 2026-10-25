begin;

alter table public.capa_records
  add column if not exists version integer not null default 1,
  add column if not exists completed_at timestamptz,
  add column if not exists completion_note text;

create table if not exists public.capa_evidence_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  capa_record_id uuid not null references public.capa_records(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  storage_ref text not null,
  evidence_kind text not null default 'closure' check (evidence_kind in ('initial','progress','closure')),
  description text,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes between 1 and 5242880),
  client_mutation_id uuid not null,
  created_at timestamptz not null default now(),
  unique(org_id,capa_record_id,client_mutation_id)
);

create table if not exists public.capa_completion_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  capa_record_id uuid not null references public.capa_records(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  closure_description text not null,
  status text not null default 'pending' check (status in ('pending','approved','revision_requested','cancelled')),
  reviewer_note text,
  reviewed_by uuid references public.profiles(id) on delete restrict,
  reviewed_at timestamptz,
  client_mutation_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(org_id,capa_record_id,client_mutation_id)
);
create unique index if not exists idx_capa_one_pending_completion
  on public.capa_completion_requests(capa_record_id) where status='pending';

create table if not exists public.capa_workflow_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  capa_record_id uuid not null references public.capa_records(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  event_type text not null,
  client_mutation_id uuid not null,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(org_id,capa_record_id,event_type,client_mutation_id)
);

create table if not exists public.capa_notification_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  capa_record_id uuid not null references public.capa_records(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null,
  notification_id uuid references public.notifications(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(capa_record_id,recipient_id,event_key)
);

alter table public.capa_evidence_items enable row level security;
alter table public.capa_completion_requests enable row level security;
alter table public.capa_workflow_events enable row level security;
alter table public.capa_notification_events enable row level security;
create policy "Active workspace members view CAPA evidence" on public.capa_evidence_items for select to authenticated using (public.is_active_workspace_member(org_id));
create policy "Active workspace members view CAPA completion requests" on public.capa_completion_requests for select to authenticated using (public.is_active_workspace_member(org_id));
create policy "Active workspace members view CAPA workflow events" on public.capa_workflow_events for select to authenticated using (public.is_active_workspace_member(org_id));
create policy "Users view own CAPA notification events" on public.capa_notification_events for select to authenticated using (recipient_id=auth.uid() and public.is_active_workspace_member(org_id));

revoke insert,update,delete on public.capa_evidence_items,public.capa_completion_requests,public.capa_workflow_events,public.capa_notification_events from authenticated;
revoke update,delete on public.capa_activity_logs from authenticated;
grant select on public.capa_evidence_items,public.capa_completion_requests,public.capa_workflow_events,public.capa_notification_events to authenticated;

create or replace function public.mobile_capa_role(p_org uuid)
returns text language sql stable security definer set search_path=public as $$
  select om.role from public.organization_members om join public.profiles p on p.id=om.user_id
  where om.organization_id=p_org and om.user_id=auth.uid() and om.status='active' and coalesce(p.is_active,true) limit 1
$$;

create or replace function public.mobile_capa_is_reviewer(p_capa public.capa_records,p_role text)
returns boolean language sql stable set search_path=public as $$
  select p_capa.user_id=auth.uid() or p_role in ('owner','admin','operations_manager','inspector')
$$;

create or replace function public.mobile_capa_notify(
  p_org uuid,p_capa uuid,p_recipient uuid,p_event_key text,p_title text,p_message text,p_priority text default 'normal'
) returns void language plpgsql security definer set search_path=public as $$
declare v_notification uuid;
begin
  if p_recipient is null then return; end if;
  insert into public.capa_notification_events(org_id,capa_record_id,recipient_id,event_key)
  values(p_org,p_capa,p_recipient,p_event_key) on conflict do nothing returning id into v_notification;
  if v_notification is null then return; end if;
  insert into public.notifications(user_id,type,category,title,message,priority,related_id,related_table,action_label,action_url,metadata)
  values(p_recipient,'capa_workflow','capa',p_title,left(p_message,500),p_priority,p_capa,'capa_records','DÖF ayrıntısını aç','/capa',jsonb_build_object('capaId',p_capa,'organizationId',p_org,'eventKey',p_event_key)) returning id into v_notification;
  update public.capa_notification_events set notification_id=v_notification where org_id=p_org and capa_record_id=p_capa and recipient_id=p_recipient and event_key=p_event_key;
end $$;

create or replace function public.list_mobile_capas(
  p_search text default null,p_status text default null,p_company_id uuid default null,p_assignee_id uuid default null,p_offset integer default 0,p_limit integer default 20
) returns table(id uuid,company_id uuid,non_conformity text,assigned_person text,assigned_user_id uuid,deadline date,status text,priority text,created_at timestamptz,version integer,overdue_days integer,pending_request_id uuid,total_count bigint)
language sql stable security definer set search_path=public as $$
  select c.id,c.company_id,c.non_conformity,c.assigned_person,c.assigned_user_id,c.deadline,c.status,c.priority,c.created_at,c.version,
    case when c.status<>'Tamamlandı' then greatest((timezone('Europe/Istanbul',now())::date-c.deadline),0) else 0 end,
    req.id,count(*) over()
  from public.capa_records c left join lateral(select r.id from public.capa_completion_requests r where r.capa_record_id=c.id and r.status='pending' limit 1) req on true
  where c.org_id=public.get_active_workspace_id() and public.is_active_workspace_member(c.org_id)
    and (nullif(btrim(coalesce(p_search,'')),'') is null or c.non_conformity ilike '%'||btrim(p_search)||'%' or c.corrective_action ilike '%'||btrim(p_search)||'%')
    and (nullif(btrim(coalesce(p_status,'')),'') is null or c.status=p_status)
    and (p_company_id is null or c.company_id=p_company_id) and (p_assignee_id is null or c.assigned_user_id=p_assignee_id)
  order by case when c.status='Tamamlandı' then 1 else 0 end,c.deadline,c.created_at desc
  offset greatest(coalesce(p_offset,0),0) limit least(greatest(coalesce(p_limit,20),1),50)
$$;

create or replace function public.get_mobile_capa_permissions(p_capa_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_role text;v_capa public.capa_records%rowtype;v_pending uuid;
begin
  if v_user is null or v_org is null or not public.is_active_workspace_member(v_org) then raise exception 'Active organization membership required';end if;
  select * into v_capa from public.capa_records where id=p_capa_id and org_id=v_org;if not found then raise exception 'CAPA is not accessible';end if;
  v_role:=public.mobile_capa_role(v_org);select id into v_pending from public.capa_completion_requests where capa_record_id=v_capa.id and status='pending' limit 1;
  return jsonb_build_object('isAssignee',v_capa.assigned_user_id=v_user,'isCreator',v_capa.user_id=v_user,'isReviewer',public.mobile_capa_is_reviewer(v_capa,v_role),'canStart',v_capa.assigned_user_id=v_user and v_capa.status='Açık','canAddEvidence',v_capa.assigned_user_id=v_user and v_capa.status='Devam Ediyor' and v_pending is null,'canRequestCompletion',v_capa.assigned_user_id=v_user and v_capa.status='Devam Ediyor' and v_pending is null,'canReview',public.mobile_capa_is_reviewer(v_capa,v_role) and v_pending is not null,'canReassign',v_role in ('owner','admin','operations_manager','inspector') and v_capa.status<>'Tamamlandı','canReopen',v_role in ('owner','admin','operations_manager','inspector') and v_capa.status='Tamamlandı','pendingRequestId',v_pending,'version',v_capa.version,'role',v_role);
end $$;

create or replace function public.start_mobile_capa(p_capa_id uuid,p_expected_version integer,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_capa public.capa_records%rowtype;v_result jsonb;
begin
  if v_user is null or p_client_mutation_id is null then raise exception 'Not authenticated or mutation id missing';end if;perform pg_advisory_xact_lock(hashtextextended('capa-start:'||p_client_mutation_id::text,0));
  select result into v_result from public.capa_workflow_events where org_id=v_org and capa_record_id=p_capa_id and event_type='started' and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;
  select * into v_capa from public.capa_records where id=p_capa_id and org_id=v_org for update;if not found or not public.is_active_workspace_member(v_org) then raise exception 'CAPA is not accessible';end if;
  if v_capa.assigned_user_id<>v_user then raise exception 'Only assignee can start CAPA';end if;if v_capa.status<>'Açık' or v_capa.version<>p_expected_version then raise exception 'Invalid state transition or version conflict';end if;
  update public.capa_records set status='Devam Ediyor',version=version+1,updated_at=now() where id=v_capa.id returning version into p_expected_version;
  insert into public.capa_activity_logs(org_id,user_id,company_id,capa_record_id,action_type,title,description,metadata) values(v_org,v_user,v_capa.company_id,v_capa.id,'started','DÖF çalışması başlatıldı','Sorumlu kişi çalışmaya başladı.',jsonb_build_object('version',p_expected_version));
  v_result:=jsonb_build_object('capaId',v_capa.id,'status','Devam Ediyor','version',p_expected_version);insert into public.capa_workflow_events(org_id,capa_record_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_capa.id,v_user,'started',p_client_mutation_id,v_result);return v_result;
end $$;

create or replace function public.add_mobile_capa_evidence(p_capa_id uuid,p_storage_path text,p_description text,p_evidence_kind text,p_expected_version integer,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public,storage as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_capa public.capa_records%rowtype;v_obj storage.objects%rowtype;v_evidence uuid;v_result jsonb;
begin
  if v_user is null or p_client_mutation_id is null then raise exception 'Not authenticated or mutation id missing';end if;perform pg_advisory_xact_lock(hashtextextended('capa-evidence:'||p_client_mutation_id::text,0));
  select result into v_result from public.capa_workflow_events where org_id=v_org and capa_record_id=p_capa_id and event_type='evidence_added' and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;
  select * into v_capa from public.capa_records where id=p_capa_id and org_id=v_org for update;if not found or not public.is_active_workspace_member(v_org) then raise exception 'CAPA is not accessible';end if;
  if v_capa.assigned_user_id<>v_user then raise exception 'Only assignee can add evidence';end if;if v_capa.status<>'Devam Ediyor' or v_capa.version<>p_expected_version then raise exception 'Invalid state or version conflict';end if;if p_evidence_kind not in ('progress','closure') then raise exception 'Evidence kind is invalid';end if;
  if (select count(*) from public.capa_evidence_items where capa_record_id=v_capa.id)>=4 then raise exception 'Evidence count limit exceeded';end if;
  select * into v_obj from storage.objects where bucket_id='capa-evidence' and name=p_storage_path and split_part(name,'/',1)=v_org::text and split_part(name,'/',2)=v_user::text and split_part(name,'/',3)=p_client_mutation_id::text;if not found or lower(coalesce(v_obj.metadata->>'mimetype',''))<>'image/jpeg' or coalesce((v_obj.metadata->>'size')::bigint,0) not between 1 and 5242880 then raise exception 'Evidence path or metadata is invalid';end if;
  insert into public.capa_evidence_items(org_id,capa_record_id,uploaded_by,storage_ref,evidence_kind,description,mime_type,size_bytes,client_mutation_id) values(v_org,v_capa.id,v_user,'storage://capa-evidence/'||p_storage_path,p_evidence_kind,nullif(btrim(coalesce(p_description,'')),''),'image/jpeg',(v_obj.metadata->>'size')::bigint,p_client_mutation_id) returning id into v_evidence;
  update public.capa_records set media_urls=coalesce(media_urls,'[]'::jsonb)||jsonb_build_array('storage://capa-evidence/'||p_storage_path),version=version+1,updated_at=now() where id=v_capa.id returning version into p_expected_version;
  insert into public.capa_activity_logs(org_id,user_id,company_id,capa_record_id,action_type,title,description,metadata) values(v_org,v_user,v_capa.company_id,v_capa.id,'evidence_added','DÖF kanıtı eklendi',nullif(btrim(coalesce(p_description,'')),''),jsonb_build_object('evidenceId',v_evidence,'kind',p_evidence_kind));
  v_result:=jsonb_build_object('capaId',v_capa.id,'evidenceId',v_evidence,'version',p_expected_version);insert into public.capa_workflow_events(org_id,capa_record_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_capa.id,v_user,'evidence_added',p_client_mutation_id,v_result);return v_result;
end $$;

create or replace function public.request_mobile_capa_completion(p_capa_id uuid,p_closure_description text,p_expected_version integer,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_capa public.capa_records%rowtype;v_request uuid;v_result jsonb;
begin
  if v_user is null or p_client_mutation_id is null then raise exception 'Not authenticated or mutation id missing';end if;perform pg_advisory_xact_lock(hashtextextended('capa-request:'||p_client_mutation_id::text,0));
  select result into v_result from public.capa_workflow_events where org_id=v_org and capa_record_id=p_capa_id and event_type='completion_requested' and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;
  select * into v_capa from public.capa_records where id=p_capa_id and org_id=v_org for update;if not found or not public.is_active_workspace_member(v_org) then raise exception 'CAPA is not accessible';end if;
  if v_capa.assigned_user_id<>v_user then raise exception 'Only assignee can request completion';end if;if v_capa.status<>'Devam Ediyor' or v_capa.version<>p_expected_version then raise exception 'Invalid state or version conflict';end if;if nullif(btrim(p_closure_description),'') is null then raise exception 'Closure description is required';end if;if not exists(select 1 from public.capa_evidence_items where capa_record_id=v_capa.id and evidence_kind in ('progress','closure')) then raise exception 'Completion evidence is required';end if;
  insert into public.capa_completion_requests(org_id,capa_record_id,requested_by,closure_description,client_mutation_id) values(v_org,v_capa.id,v_user,btrim(p_closure_description),p_client_mutation_id) returning id into v_request;
  update public.capa_records set version=version+1,updated_at=now() where id=v_capa.id returning version into p_expected_version;
  insert into public.capa_activity_logs(org_id,user_id,company_id,capa_record_id,action_type,title,description,metadata) values(v_org,v_user,v_capa.company_id,v_capa.id,'completion_requested','Tamamlanma talebi gönderildi',btrim(p_closure_description),jsonb_build_object('requestId',v_request));
  perform public.mobile_capa_notify(v_org,v_capa.id,v_capa.user_id,'completion_requested:'||v_request,'DÖF tamamlanma talebi',v_capa.non_conformity,case when v_capa.priority='Kritik' then 'high' else 'normal' end);
  v_result:=jsonb_build_object('capaId',v_capa.id,'requestId',v_request,'status',v_capa.status,'version',p_expected_version);insert into public.capa_workflow_events(org_id,capa_record_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_capa.id,v_user,'completion_requested',p_client_mutation_id,v_result);return v_result;
end $$;

create or replace function public.review_mobile_capa_completion(p_request_id uuid,p_decision text,p_note text,p_expected_version integer,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_role text;v_request public.capa_completion_requests%rowtype;v_capa public.capa_records%rowtype;v_result jsonb;v_status text;
begin
  if v_user is null or p_client_mutation_id is null then raise exception 'Not authenticated or mutation id missing';end if;if p_decision not in ('approve','revision') then raise exception 'Review decision is invalid';end if;perform pg_advisory_xact_lock(hashtextextended('capa-review:'||p_client_mutation_id::text,0));
  select * into v_request from public.capa_completion_requests where id=p_request_id and org_id=v_org for update;if not found then raise exception 'Completion request is not accessible';end if;
  select * into v_capa from public.capa_records where id=v_request.capa_record_id and org_id=v_org for update;if not found or not public.is_active_workspace_member(v_org) then raise exception 'CAPA is not accessible';end if;
  select result into v_result from public.capa_workflow_events where org_id=v_org and capa_record_id=v_capa.id and event_type='completion_'||p_decision and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;
  v_role:=public.mobile_capa_role(v_org);if not public.mobile_capa_is_reviewer(v_capa,v_role) then raise exception 'Reviewer permission required';end if;if v_request.status<>'pending' or v_capa.status<>'Devam Ediyor' or v_capa.version<>p_expected_version then raise exception 'Request already reviewed or version conflict';end if;if p_decision='revision' and nullif(btrim(coalesce(p_note,'')),'') is null then raise exception 'Revision note is required';end if;
  update public.capa_completion_requests set status=case when p_decision='approve' then 'approved' else 'revision_requested' end,reviewer_note=nullif(btrim(coalesce(p_note,'')),''),reviewed_by=v_user,reviewed_at=now(),updated_at=now() where id=v_request.id;
  v_status:=case when p_decision='approve' then 'Tamamlandı' else 'Devam Ediyor' end;
  update public.capa_records set status=v_status,completion_note=case when p_decision='approve' then v_request.closure_description else completion_note end,completed_at=case when p_decision='approve' then now() else null end,version=version+1,updated_at=now() where id=v_capa.id returning version into p_expected_version;
  insert into public.capa_activity_logs(org_id,user_id,company_id,capa_record_id,action_type,title,description,metadata) values(v_org,v_user,v_capa.company_id,v_capa.id,case when p_decision='approve' then 'completion_approved' else 'revision_requested' end,case when p_decision='approve' then 'DÖF tamamlanması onaylandı' else 'DÖF için revizyon istendi' end,nullif(btrim(coalesce(p_note,'')),''),jsonb_build_object('requestId',v_request.id));
  perform public.mobile_capa_notify(v_org,v_capa.id,v_capa.assigned_user_id,case when p_decision='approve' then 'completion_approved:' else 'revision_requested:' end||v_request.id,case when p_decision='approve' then 'DÖF tamamlanması onaylandı' else 'DÖF revizyon istiyor' end,coalesce(nullif(btrim(coalesce(p_note,'')),''),v_capa.non_conformity),case when p_decision='revision' then 'high' else 'normal' end);
  v_result:=jsonb_build_object('capaId',v_capa.id,'requestId',v_request.id,'status',v_status,'version',p_expected_version);insert into public.capa_workflow_events(org_id,capa_record_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_capa.id,v_user,'completion_'||p_decision,p_client_mutation_id,v_result);return v_result;
end $$;

create or replace function public.update_mobile_capa_assignment(p_capa_id uuid,p_assigned_user_id uuid,p_deadline date,p_expected_version integer,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_role text;v_capa public.capa_records%rowtype;v_assignee public.profiles%rowtype;v_result jsonb;
begin
  if v_user is null or p_client_mutation_id is null then raise exception 'Not authenticated or mutation id missing';end if;perform pg_advisory_xact_lock(hashtextextended('capa-assign:'||p_client_mutation_id::text,0));
  select * into v_capa from public.capa_records where id=p_capa_id and org_id=v_org for update;if not found or not public.is_active_workspace_member(v_org) then raise exception 'CAPA is not accessible';end if;select result into v_result from public.capa_workflow_events where org_id=v_org and capa_record_id=v_capa.id and event_type='assignment_updated' and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;
  v_role:=public.mobile_capa_role(v_org);if v_role not in ('owner','admin','operations_manager','inspector') then raise exception 'Manager permission required';end if;if v_capa.status='Tamamlandı' or v_capa.version<>p_expected_version or p_deadline<timezone('Europe/Istanbul',now())::date then raise exception 'Completed CAPA cannot be edited, version conflict, or deadline is invalid';end if;
  select p.* into v_assignee from public.profiles p join public.organization_members om on om.user_id=p.id and om.organization_id=v_org and om.status='active' where p.id=p_assigned_user_id and coalesce(p.is_active,true);if not found then raise exception 'Assignee is not an active organization member';end if;
  update public.capa_records set assigned_user_id=p_assigned_user_id,assigned_person=coalesce(nullif(v_assignee.full_name,''),v_assignee.email),deadline=p_deadline,version=version+1,updated_at=now() where id=v_capa.id returning version into p_expected_version;
  insert into public.capa_activity_logs(org_id,user_id,company_id,capa_record_id,action_type,title,description,metadata) values(v_org,v_user,v_capa.company_id,v_capa.id,'assignment_updated','DÖF sorumlusu veya termini güncellendi',null,jsonb_build_object('assignedUserId',p_assigned_user_id,'deadline',p_deadline));perform public.mobile_capa_notify(v_org,v_capa.id,p_assigned_user_id,'assignment_updated:'||p_client_mutation_id,'DÖF görevi güncellendi',v_capa.non_conformity,'normal');
  v_result:=jsonb_build_object('capaId',v_capa.id,'version',p_expected_version);insert into public.capa_workflow_events(org_id,capa_record_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_capa.id,v_user,'assignment_updated',p_client_mutation_id,v_result);return v_result;
end $$;

create or replace function public.reopen_mobile_capa(p_capa_id uuid,p_reason text,p_expected_version integer,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_org uuid:=public.get_active_workspace_id();v_role text;v_capa public.capa_records%rowtype;v_result jsonb;
begin
  if v_user is null or p_client_mutation_id is null then raise exception 'Not authenticated or mutation id missing';end if;perform pg_advisory_xact_lock(hashtextextended('capa-reopen:'||p_client_mutation_id::text,0));select * into v_capa from public.capa_records where id=p_capa_id and org_id=v_org for update;if not found or not public.is_active_workspace_member(v_org) then raise exception 'CAPA is not accessible';end if;select result into v_result from public.capa_workflow_events where org_id=v_org and capa_record_id=v_capa.id and event_type='reopened' and client_mutation_id=p_client_mutation_id;if found then return v_result;end if;v_role:=public.mobile_capa_role(v_org);if v_role not in ('owner','admin','operations_manager','inspector') then raise exception 'Manager permission required';end if;if v_capa.status<>'Tamamlandı' or v_capa.version<>p_expected_version or nullif(btrim(p_reason),'') is null then raise exception 'Invalid state, version conflict, or reason missing';end if;
  update public.capa_records set status='Devam Ediyor',completed_at=null,version=version+1,updated_at=now() where id=v_capa.id returning version into p_expected_version;insert into public.capa_activity_logs(org_id,user_id,company_id,capa_record_id,action_type,title,description,metadata) values(v_org,v_user,v_capa.company_id,v_capa.id,'reopened','DÖF yeniden açıldı',btrim(p_reason),'{}');perform public.mobile_capa_notify(v_org,v_capa.id,v_capa.assigned_user_id,'reopened:'||p_client_mutation_id,'DÖF yeniden açıldı',btrim(p_reason),'high');v_result:=jsonb_build_object('capaId',v_capa.id,'status','Devam Ediyor','version',p_expected_version);insert into public.capa_workflow_events(org_id,capa_record_id,actor_id,event_type,client_mutation_id,result) values(v_org,v_capa.id,v_user,'reopened',p_client_mutation_id,v_result);return v_result;
end $$;

create or replace function public.refresh_my_capa_deadline_notifications()
returns integer language plpgsql security definer set search_path=public as $$
declare v_org uuid:=public.get_active_workspace_id();v_row record;v_count integer:=0;v_key text;
begin
  if auth.uid() is null or v_org is null or not public.is_active_workspace_member(v_org) then raise exception 'Active organization membership required';end if;
  for v_row in select c.* from public.capa_records c where c.org_id=v_org and c.status<>'Tamamlandı' and c.assigned_user_id is not null and c.deadline<=timezone('Europe/Istanbul',now())::date+3 loop
    v_key:=case when v_row.deadline<timezone('Europe/Istanbul',now())::date then 'overdue:' else 'due_soon:' end||v_row.deadline::text;
    if not exists(select 1 from public.capa_notification_events where capa_record_id=v_row.id and recipient_id=v_row.assigned_user_id and event_key=v_key) then perform public.mobile_capa_notify(v_org,v_row.id,v_row.assigned_user_id,v_key,case when v_row.deadline<timezone('Europe/Istanbul',now())::date then 'Gecikmiş DÖF' else 'DÖF termini yaklaşıyor' end,v_row.non_conformity,case when v_row.deadline<timezone('Europe/Istanbul',now())::date then 'high' else 'normal' end);v_count:=v_count+1;end if;
  end loop;return v_count;
end $$;

revoke all on function public.mobile_capa_role(uuid),public.mobile_capa_is_reviewer(public.capa_records,text),public.mobile_capa_notify(uuid,uuid,uuid,text,text,text,text) from public,anon,authenticated;
revoke all on function public.list_mobile_capas(text,text,uuid,uuid,integer,integer),public.get_mobile_capa_permissions(uuid),public.start_mobile_capa(uuid,integer,uuid),public.add_mobile_capa_evidence(uuid,text,text,text,integer,uuid),public.request_mobile_capa_completion(uuid,text,integer,uuid),public.review_mobile_capa_completion(uuid,text,text,integer,uuid),public.update_mobile_capa_assignment(uuid,uuid,date,integer,uuid),public.reopen_mobile_capa(uuid,text,integer,uuid),public.refresh_my_capa_deadline_notifications() from public,anon;
grant execute on function public.list_mobile_capas(text,text,uuid,uuid,integer,integer),public.get_mobile_capa_permissions(uuid),public.start_mobile_capa(uuid,integer,uuid),public.add_mobile_capa_evidence(uuid,text,text,text,integer,uuid),public.request_mobile_capa_completion(uuid,text,integer,uuid),public.review_mobile_capa_completion(uuid,text,text,integer,uuid),public.update_mobile_capa_assignment(uuid,uuid,date,integer,uuid),public.reopen_mobile_capa(uuid,text,integer,uuid),public.refresh_my_capa_deadline_notifications() to authenticated;

commit;
