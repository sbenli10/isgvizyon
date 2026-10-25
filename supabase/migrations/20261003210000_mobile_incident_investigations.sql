begin;

-- All state-changing paths below lock the operational row with SELECT ... FOR UPDATE.

-- Phase 3C extends the operational incident model. The existing document/report
-- table remains the single investigation header and is linked to the incident.
alter table public.incident_reports add column if not exists version integer not null default 1;
alter table public.incident_investigation_reports
  add column if not exists incident_report_id uuid references public.incident_reports(id) on delete cascade,
  add column if not exists reviewer_profile_id uuid references public.profiles(id) on delete set null,
  add column if not exists approver_profile_id uuid references public.profiles(id) on delete set null,
  add column if not exists investigation_summary text,
  add column if not exists direct_cause text,
  add column if not exists contributing_cause text,
  add column if not exists root_cause text,
  add column if not exists root_cause_category text,
  add column if not exists version integer not null default 1;
create unique index if not exists uq_incident_investigation_operational_report on public.incident_investigation_reports(incident_report_id) where incident_report_id is not null;

alter table public.incident_actions
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade,
  add column if not exists description text,
  add column if not exists action_type text,
  add column if not exists assigned_user_id uuid references public.profiles(id) on delete set null,
  add column if not exists priority text not null default 'Orta',
  add column if not exists finding_id uuid,
  add column if not exists is_mandatory boolean not null default true,
  add column if not exists version integer not null default 1,
  add column if not exists completion_requested_at timestamptz,
  add column if not exists completion_requested_by uuid references public.profiles(id) on delete set null,
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by uuid references public.profiles(id) on delete set null;

create table if not exists public.incident_timeline_entries(
  id uuid primary key default gen_random_uuid(), report_id uuid not null references public.incident_reports(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade, phase text not null check(phase in('pre_incident','incident','initial_response','follow_up')),
  description text not null, occurred_at timestamptz, source_user_id uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now()
);
create table if not exists public.incident_findings(
  id uuid primary key default gen_random_uuid(), report_id uuid not null references public.incident_reports(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade, observation text not null,
  classification text check(classification is null or classification in('human_error','unsafe_condition','training_gap','process_gap','equipment_failure','environmental_factor','contractor_issue','other')),
  work_area text, evidence_attachment_ids uuid[] not null default '{}', created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.incident_actions drop constraint if exists incident_actions_finding_id_fkey;
alter table public.incident_actions add constraint incident_actions_finding_id_fkey foreign key(finding_id) references public.incident_findings(id) on delete set null;
create table if not exists public.incident_finding_conversions(
  id uuid primary key default gen_random_uuid(), finding_id uuid not null references public.incident_findings(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade, conversion_type text not null check(conversion_type in('risk','capa')),
  risk_assessment_id uuid, risk_item_id uuid, capa_id uuid, client_mutation_id uuid not null, created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(), unique(organization_id,client_mutation_id)
);
create unique index if not exists uq_incident_finding_active_capa on public.incident_finding_conversions(finding_id) where conversion_type='capa' and capa_id is not null;
create table if not exists public.incident_sensitive_access_logs(
  id uuid primary key default gen_random_uuid(), report_id uuid not null references public.incident_reports(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade, viewer_id uuid not null references public.profiles(id) on delete restrict,
  data_category text not null check(data_category in('health','witness')), access_reason text not null default 'incident_detail', accessed_at timestamptz not null default now()
);
create table if not exists public.incident_report_corrections(
  id uuid primary key default gen_random_uuid(), report_id uuid not null references public.incident_reports(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade, actor_id uuid not null references public.profiles(id) on delete restrict,
  field_name text not null, old_value jsonb, new_value jsonb, reason text not null, created_at timestamptz not null default now()
);
create table if not exists public.incident_mutation_events(
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  report_id uuid references public.incident_reports(id) on delete cascade, client_mutation_id uuid not null, operation text not null,
  result jsonb not null default '{}'::jsonb, actor_id uuid not null references public.profiles(id) on delete restrict, created_at timestamptz not null default now(),
  unique(organization_id,client_mutation_id)
);
create index if not exists idx_incident_timeline_report on public.incident_timeline_entries(report_id,created_at);
create index if not exists idx_incident_findings_report on public.incident_findings(report_id,created_at);
create index if not exists idx_incident_sensitive_audit_report on public.incident_sensitive_access_logs(report_id,accessed_at desc);

alter table public.incident_timeline_entries enable row level security; alter table public.incident_findings enable row level security;
alter table public.incident_finding_conversions enable row level security; alter table public.incident_sensitive_access_logs enable row level security;
alter table public.incident_report_corrections enable row level security; alter table public.incident_mutation_events enable row level security;

create or replace function public.mobile_incident_can_view(p_report uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.incident_reports r where r.id=p_report and public.mobile_incident_member(r.organization_id) and
   (r.incident_type='near_miss' or r.user_id=auth.uid() or r.assigned_profile_id=auth.uid() or public.mobile_incident_role(r.organization_id)=any(array['owner','admin','operations_manager','inspector'])))
$$;
create or replace function public.mobile_incident_can_investigate(p_report uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.incident_reports r where r.id=p_report and public.mobile_incident_can_view(r.id) and
   (r.assigned_profile_id=auth.uid() or public.mobile_incident_role(r.organization_id)=any(array['owner','admin','operations_manager','inspector'])))
$$;
create or replace function public.mobile_incident_health_reader(p_report uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.incident_reports r join public.osgb_assignments a on a.company_id=r.company_id and a.status='active'
   join public.osgb_personnel p on p.id=a.personnel_id and p.user_id=auth.uid() and p.is_active=true and p.role='hekim'
   where r.id=p_report and public.mobile_incident_can_view(r.id))
$$;
create or replace function public.mobile_incident_witness_reader(p_report uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.incident_reports r where r.id=p_report and public.mobile_incident_can_view(r.id) and
  (r.user_id=auth.uid() or r.assigned_profile_id=auth.uid() or public.mobile_incident_role(r.organization_id)=any(array['owner','admin','operations_manager','inspector'])))
$$;
revoke all on function public.mobile_incident_can_view(uuid),public.mobile_incident_can_investigate(uuid),public.mobile_incident_health_reader(uuid),public.mobile_incident_witness_reader(uuid) from public,anon;
grant execute on function public.mobile_incident_can_view(uuid),public.mobile_incident_can_investigate(uuid),public.mobile_incident_health_reader(uuid),public.mobile_incident_witness_reader(uuid) to authenticated;

drop policy if exists "Mobile incident organization scope" on public.incident_reports;
drop policy if exists "Users can view own incident reports" on public.incident_reports;
drop policy if exists "Users can insert own incident reports" on public.incident_reports;
drop policy if exists "Users can update own incident reports" on public.incident_reports;
create policy "Mobile incident privacy scope" on public.incident_reports as restrictive for select to authenticated using(public.mobile_incident_can_view(id));
create policy "Mobile incident permitted view" on public.incident_reports for select to authenticated using(public.mobile_incident_can_view(id));
create policy "Mobile incident mutation scope" on public.incident_reports as restrictive for insert to authenticated with check(public.mobile_incident_member(organization_id));
create policy "Mobile incident permitted insert" on public.incident_reports for insert to authenticated with check(user_id=auth.uid() and public.mobile_incident_member(organization_id));
create policy "Mobile incident update scope" on public.incident_reports as restrictive for update to authenticated using(public.mobile_incident_can_investigate(id)) with check(public.mobile_incident_can_investigate(id));
create policy "Mobile incident permitted update" on public.incident_reports for update to authenticated using(public.mobile_incident_can_investigate(id)) with check(public.mobile_incident_can_investigate(id));
drop policy if exists "Incident health authorized read" on public.incident_health_details;
create policy "Incident health verified clinician read" on public.incident_health_details for select to authenticated using(public.mobile_incident_health_reader(report_id));
drop policy if exists "Incident witnesses authorized read" on public.incident_witnesses;
create policy "Incident witness authorized read" on public.incident_witnesses for select to authenticated using(public.mobile_incident_witness_reader(report_id));

create policy "Incident investigation timeline read" on public.incident_timeline_entries for select to authenticated using(public.mobile_incident_can_view(report_id));
create policy "Incident investigation finding read" on public.incident_findings for select to authenticated using(public.mobile_incident_can_view(report_id));
create policy "Incident action organization read" on public.incident_actions as restrictive for select to authenticated using(public.mobile_incident_can_view(report_id));
drop policy if exists "Users can view own incident actions" on public.incident_actions;
create policy "Incident action permitted read" on public.incident_actions for select to authenticated using(public.mobile_incident_can_view(report_id));
create policy "Incident conversion organization read" on public.incident_finding_conversions for select to authenticated using(exists(select 1 from public.incident_findings f where f.id=finding_id and public.mobile_incident_can_view(f.report_id)));
create policy "Incident investigation header read" on public.incident_investigation_reports as restrictive for select to authenticated using(incident_report_id is null and user_id=auth.uid() or incident_report_id is not null and public.mobile_incident_can_view(incident_report_id));
drop policy if exists "Users can view incident investigation reports" on public.incident_investigation_reports;
create policy "Incident investigation permitted read" on public.incident_investigation_reports for select to authenticated using((incident_report_id is null and user_id=auth.uid()) or (incident_report_id is not null and public.mobile_incident_can_view(incident_report_id)));

drop policy if exists "Mobile incident attachment scope" on public.incident_attachments;
drop policy if exists "Users can view own incident attachments" on public.incident_attachments;
create policy "Incident attachment permitted read" on public.incident_attachments for select to authenticated using(public.mobile_incident_can_view(report_id));
drop policy if exists "Mobile incident storage scope" on storage.objects;
create policy "Mobile incident storage authorized read" on storage.objects for select to authenticated using(bucket_id<>'incident-files' or exists(select 1 from public.incident_attachments a where a.file_path=name and public.mobile_incident_can_view(a.report_id)));
drop policy if exists "Authenticated users can upload incident files" on storage.objects;
drop policy if exists "Authenticated users can update incident files" on storage.objects;
drop policy if exists "Authenticated users can delete incident files" on storage.objects;
create policy "Mobile incident storage scoped write" on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'incident-files' or (public.mobile_incident_member(nullif((storage.foldername(name))[1],'')::uuid) and auth.uid()::text=(storage.foldername(name))[2]));
create policy "Mobile incident storage permitted write" on storage.objects for insert to authenticated with check(bucket_id='incident-files' and public.mobile_incident_member(nullif((storage.foldername(name))[1],'')::uuid) and auth.uid()::text=(storage.foldername(name))[2]);
create policy "Mobile incident storage uploader delete" on storage.objects for delete to authenticated using(bucket_id='incident-files' and public.mobile_incident_member(nullif((storage.foldername(name))[1],'')::uuid) and auth.uid()::text=(storage.foldername(name))[2]);

create or replace function public.list_mobile_incidents(p_search text default null,p_type text default null,p_status text default null,p_company_id uuid default null,p_from date default null,p_to date default null,p_offset integer default 0,p_limit integer default 20)
returns table(id uuid,incident_number text,incident_type text,title text,company_id uuid,company_name text,incident_date timestamptz,severity text,status text,affected_person_summary text,responsible_name text,requires_notification boolean,official_notification_status text,next_action_at date,total_count bigint)
language plpgsql security definer set search_path=public as $$
declare v_org uuid;
begin
 select p.organization_id into v_org from public.profiles p where p.id=auth.uid() and coalesce(p.is_active,true);
 if v_org is null then raise exception 'membership_required' using errcode='42501';end if;
 return query with filtered as(
  select r.*,c.company_name,owner.full_name responsible,
   case when r.incident_type='work_accident' and not public.mobile_incident_can_view(r.id) then null when public.mobile_incident_witness_reader(r.id) then coalesce(e.full_name,r.affected_person) when r.affected_employee_id is not null or r.affected_person is not null then 'Kişi bilgisi kısıtlı' end affected_summary,
   (select min(a.due_date) from public.incident_actions a where a.report_id=r.id and a.status in('open','in_progress')) next_due
  from public.incident_reports r join public.isgkatip_companies c on c.id=r.company_id left join public.profiles owner on owner.id=r.assigned_profile_id left join public.osgb_company_employees e on e.id=r.affected_employee_id
  where r.organization_id=v_org and c.org_id=v_org and public.mobile_incident_can_view(r.id)
   and (p_type is null or r.incident_type=p_type) and (p_status is null or r.status=p_status) and (p_company_id is null or r.company_id=p_company_id)
   and (p_from is null or r.incident_date>=p_from::timestamptz) and (p_to is null or r.incident_date<(p_to+1)::timestamptz)
   and (nullif(btrim(coalesce(p_search,'')),'') is null or r.incident_number ilike '%'||btrim(p_search)||'%' or r.title ilike '%'||btrim(p_search)||'%' or c.company_name ilike '%'||btrim(p_search)||'%')
 )select f.id,f.incident_number,f.incident_type,f.title,f.company_id,f.company_name,f.incident_date,f.severity,f.status,f.affected_summary,f.responsible,f.requires_notification,case when f.requires_notification then 'reminder_only' else 'not_required' end,f.next_due,count(*)over() from filtered f order by f.incident_date desc,f.id limit least(greatest(p_limit,1),50) offset greatest(p_offset,0);
end $$;

create or replace function public.get_mobile_incident(p_incident_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.incident_reports%rowtype;v_private boolean;v_health boolean;v_result jsonb;
begin select * into r from public.incident_reports where id=p_incident_id;if r.id is null or not public.mobile_incident_can_view(r.id) then return null;end if;
 v_private:=public.mobile_incident_witness_reader(r.id);v_health:=public.mobile_incident_health_reader(r.id);
 if v_health then insert into public.incident_sensitive_access_logs(report_id,organization_id,viewer_id,data_category)values(r.id,r.organization_id,auth.uid(),'health');end if;
 if v_private then insert into public.incident_sensitive_access_logs(report_id,organization_id,viewer_id,data_category)values(r.id,r.organization_id,auth.uid(),'witness');end if;
 select jsonb_build_object('id',r.id,'incident_number',r.incident_number,'incident_type',r.incident_type,'title',r.title,'company_id',r.company_id,'company_name',c.company_name,'incident_date',r.incident_date,'severity',r.severity,'status',r.status,'description',r.description,'location',r.location,'immediate_action',r.immediate_action,'corrective_action',r.corrective_action,'reported_by',r.reported_by,'requires_notification',r.requires_notification,'official_notification_status',case when r.requires_notification then 'reminder_only' else 'not_required' end,'responsible_name',owner.full_name,'next_action_at',null,'total_count',1,
  'affected_person_summary',case when v_private then coalesce(e.full_name,r.affected_person) when r.affected_employee_id is not null or r.affected_person is not null then 'Kişi bilgisi kısıtlı' end,'can_view_private',v_private,
  'health',case when v_health then(select to_jsonb(h)-'report_id'-'organization_id'-'created_by'-'created_at'-'updated_at' from public.incident_health_details h where h.report_id=r.id)end,
  'witnesses',case when v_private then coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'display_name',w.display_name,'statement',w.statement)order by w.created_at)from public.incident_witnesses w where w.report_id=r.id),'[]'::jsonb)else'[]'::jsonb end,
  'attachments',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'file_name',a.file_name,'mime_type',a.mime_type,'file_size',a.file_size,'category',a.category,'storage_path',a.file_path)order by a.created_at)from public.incident_attachments a where a.report_id=r.id),'[]'::jsonb),
  'activity',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'event_type',l.event_type,'created_at',l.created_at,'actor_name',p.full_name)order by l.created_at desc)from public.incident_activity_logs l left join public.profiles p on p.id=l.actor_id where l.report_id=r.id),'[]'::jsonb))into v_result from public.isgkatip_companies c left join public.profiles owner on owner.id=r.assigned_profile_id left join public.osgb_company_employees e on e.id=r.affected_employee_id where c.id=r.company_id;return v_result;end $$;

create or replace function public.get_mobile_incident_investigation(p_incident_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.incident_reports%rowtype; v_org uuid; v_header public.incident_investigation_reports%rowtype; v_health boolean; v_witness boolean;
begin
 select * into r from public.incident_reports where id=p_incident_id;
 if r.id is null or not public.mobile_incident_can_view(r.id) then return null; end if;
 v_org:=r.organization_id; v_health:=public.mobile_incident_health_reader(r.id); v_witness:=public.mobile_incident_witness_reader(r.id);
 if v_health then insert into public.incident_sensitive_access_logs(report_id,organization_id,viewer_id,data_category) values(r.id,v_org,auth.uid(),'health'); end if;
 if v_witness then insert into public.incident_sensitive_access_logs(report_id,organization_id,viewer_id,data_category) values(r.id,v_org,auth.uid(),'witness'); end if;
 select * into v_header from public.incident_investigation_reports h where h.incident_report_id=r.id;
 return jsonb_build_object('incident_id',r.id,'incident_number',r.incident_number,'incident_type',r.incident_type,'title',r.title,
  'company_name',(select c.company_name from public.isgkatip_companies c where c.id=r.company_id),'status',r.status,'version',r.version,
  'reviewer_name',(select p.full_name from public.profiles p where p.id=coalesce(v_header.reviewer_profile_id,r.assigned_profile_id)),
  'investigation_summary',v_header.investigation_summary,'direct_cause',v_header.direct_cause,'contributing_cause',v_header.contributing_cause,
  'root_cause',coalesce(v_header.root_cause,r.root_cause),'root_cause_category',v_header.root_cause_category,'five_whys',coalesce(v_header.five_why_answers,'[]'::jsonb),'ishikawa',coalesce(v_header.ishikawa,'{}'::jsonb),
  'timeline',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'phase',t.phase,'description',t.description,'source_name',p.full_name,'occurred_at',t.occurred_at,'created_at',t.created_at) order by t.created_at) from public.incident_timeline_entries t left join public.profiles p on p.id=t.source_user_id where t.report_id=r.id),'[]'::jsonb),
  'findings',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'observation',f.observation,'classification',f.classification,'work_area',f.work_area,'evidence_attachment_ids',f.evidence_attachment_ids,'risk_id',x.risk_assessment_id,'capa_id',x.capa_id,'created_at',f.created_at) order by f.created_at) from public.incident_findings f left join lateral(select c.risk_assessment_id,c.capa_id from public.incident_finding_conversions c where c.finding_id=f.id order by c.created_at desc limit 1)x on true where f.report_id=r.id),'[]'::jsonb),
  'actions',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'action_title',a.action_title,'description',a.description,'action_type',a.action_type,'assigned_user_id',a.assigned_user_id,'owner_name',coalesce(p.full_name,a.owner_name),'due_date',a.due_date,'priority',a.priority,'status',a.status,'is_mandatory',a.is_mandatory,'version',a.version) order by a.created_at) from public.incident_actions a left join public.profiles p on p.id=a.assigned_user_id where a.report_id=r.id),'[]'::jsonb),
  'permissions',jsonb_build_object('can_investigate',public.mobile_incident_can_investigate(r.id),'can_manage_actions',public.mobile_incident_can_investigate(r.id),'can_close',public.mobile_incident_can_investigate(r.id),'can_reopen',public.mobile_incident_role(v_org)=any(array['owner','admin','operations_manager']),'can_convert',public.mobile_incident_can_investigate(r.id),'can_view_health',v_health,'can_view_witnesses',v_witness));
end $$;

create or replace function public.mobile_incident_mutation_once(p_org uuid,p_report uuid,p_mutation uuid,p_operation text)
returns jsonb language plpgsql security definer set search_path=public as $$ declare v jsonb; begin
 if p_mutation is null then raise exception 'client_mutation_id_required' using errcode='22023'; end if;
 select result into v from public.incident_mutation_events where organization_id=p_org and client_mutation_id=p_mutation;
 return v;
end $$;

create or replace function public.mobile_incident_notify(p_report uuid,p_recipient uuid,p_event_key text,p_title text,p_message text)
returns void language plpgsql security definer set search_path=public as $$declare r public.incident_reports%rowtype;v_event uuid;v_notification uuid;begin select * into r from public.incident_reports where id=p_report;if r.id is null or p_recipient is null then return;end if;insert into public.incident_notification_events(report_id,organization_id,recipient_id,event_key)values(r.id,r.organization_id,p_recipient,p_event_key)on conflict do nothing returning id into v_event;if v_event is not null then insert into public.notifications(user_id,type,category,title,message,priority,related_id,related_table,action_label,action_url,metadata)values(p_recipient,'incident_investigation','osgb',p_title,left(p_message,240),'normal',r.id,'incident_reports','Olayı aç','/incidents',jsonb_build_object('incidentId',r.id,'organizationId',r.organization_id,'eventKey',p_event_key))returning id into v_notification;update public.incident_notification_events set notification_id=v_notification where id=v_event;end if;end $$;

create or replace function public.transition_mobile_incident_investigation(p_incident_id uuid,p_operation text,p_expected_version integer,p_reason text,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.incident_reports%rowtype; v_existing jsonb; v_status text; v_result jsonb;
begin
 select * into r from public.incident_reports where id=p_incident_id for update;
 if r.id is null or not public.mobile_incident_can_investigate(r.id) then raise exception 'forbidden' using errcode='42501'; end if;
 v_existing:=public.mobile_incident_mutation_once(r.organization_id,r.id,p_client_mutation_id,p_operation); if v_existing is not null then return v_existing; end if;
 if r.version<>p_expected_version then raise exception 'version_conflict' using errcode='40001'; end if;
 if p_operation='start' and r.status='open' then v_status:='investigating';
 elsif p_operation='close' and r.status in('investigating','action_required') then
   if nullif(btrim(coalesce(p_reason,'')),'') is null then raise exception 'closure_reason_required' using errcode='22023'; end if;
   if not exists(select 1 from public.incident_investigation_reports h where h.incident_report_id=r.id and nullif(btrim(h.root_cause),'') is not null) then raise exception 'root_cause_required' using errcode='22023'; end if;
   if exists(select 1 from public.incident_actions a where a.report_id=r.id and a.is_mandatory and a.status not in('completed','cancelled')) then raise exception 'mandatory_actions_open' using errcode='23514'; end if;
   v_status:='closed';
 elsif p_operation='reopen' and r.status='closed' and public.mobile_incident_role(r.organization_id)=any(array['owner','admin','operations_manager']) then
   if length(btrim(coalesce(p_reason,'')))<3 then raise exception 'reopen_reason_required' using errcode='22023'; end if; v_status:='investigating';
 else raise exception 'invalid_transition' using errcode='23514'; end if;
 update public.incident_reports set status=v_status,version=version+1,closed_at=case when v_status='closed' then now() else null end,closed_by=case when v_status='closed' then auth.uid() else null end where id=r.id;
 insert into public.incident_activity_logs(report_id,organization_id,actor_id,event_type,metadata) values(r.id,r.organization_id,auth.uid(),'investigation_'||p_operation,jsonb_build_object('from',r.status,'to',v_status,'reason',p_reason));
 v_result:=jsonb_build_object('incidentId',r.id,'status',v_status,'version',r.version+1);
 insert into public.incident_mutation_events(organization_id,report_id,client_mutation_id,operation,result,actor_id) values(r.organization_id,r.id,p_client_mutation_id,p_operation,v_result,auth.uid()); return v_result;
end $$;

create or replace function public.save_mobile_incident_causes(p_incident_id uuid,p_summary text,p_direct_cause text,p_contributing_cause text,p_root_cause text,p_root_cause_category text,p_five_whys jsonb,p_expected_version integer,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.incident_reports%rowtype; v_existing jsonb; v_result jsonb; v_company uuid;
begin select * into r from public.incident_reports where id=p_incident_id for update;
 if r.id is null or not public.mobile_incident_can_investigate(r.id) then raise exception 'forbidden' using errcode='42501'; end if;
 v_existing:=public.mobile_incident_mutation_once(r.organization_id,r.id,p_client_mutation_id,'save_causes');if v_existing is not null then return v_existing;end if;
 if r.version<>p_expected_version then raise exception 'version_conflict' using errcode='40001';end if;
 if length(btrim(coalesce(p_direct_cause,'')))<3 or length(btrim(coalesce(p_root_cause,'')))<3 then raise exception 'cause_required' using errcode='22023';end if;
 if p_root_cause_category not in('human_error','unsafe_condition','training_gap','process_gap','equipment_failure','environmental_factor','contractor_issue','other') then raise exception 'invalid_root_cause_category' using errcode='22023';end if;
 if jsonb_typeof(coalesce(p_five_whys,'[]'))<>'array' or exists(select 1 from jsonb_array_elements(coalesce(p_five_whys,'[]'))x where length(btrim(coalesce(x->>'question','')))<3 or length(btrim(coalesce(x->>'answer','')))<3) then raise exception 'invalid_five_whys' using errcode='22023';end if;
 select c.id into v_company from public.companies c join public.isgkatip_companies i on i.org_id=c.organization_id and (i.sgk_no=c.tax_number or i.sgk_no=c.id::text) where i.id=r.company_id and c.organization_id=r.organization_id limit 1;
 insert into public.incident_investigation_reports(user_id,organization_id,company_id,company_name,incident_report_id,reviewer_profile_id,incident_summary,investigation_summary,direct_cause,contributing_cause,root_cause,root_cause_category,five_why_answers,status)
 values(auth.uid(),r.organization_id,v_company,(select company_name from public.isgkatip_companies where id=r.company_id),r.id,auth.uid(),r.description,p_summary,p_direct_cause,p_contributing_cause,p_root_cause,p_root_cause_category,p_five_whys,'Taslak')
 on conflict(incident_report_id) do update set reviewer_profile_id=coalesce(incident_investigation_reports.reviewer_profile_id,auth.uid()),investigation_summary=excluded.investigation_summary,direct_cause=excluded.direct_cause,contributing_cause=excluded.contributing_cause,root_cause=excluded.root_cause,root_cause_category=excluded.root_cause_category,five_why_answers=excluded.five_why_answers,version=incident_investigation_reports.version+1,updated_at=now();
 update public.incident_reports set root_cause=p_root_cause,root_cause_category=p_root_cause_category,version=version+1 where id=r.id;
 insert into public.incident_activity_logs(report_id,organization_id,actor_id,event_type) values(r.id,r.organization_id,auth.uid(),'root_causes_saved');v_result:=jsonb_build_object('incidentId',r.id,'version',r.version+1);
 insert into public.incident_mutation_events(organization_id,report_id,client_mutation_id,operation,result,actor_id) values(r.organization_id,r.id,p_client_mutation_id,'save_causes',v_result,auth.uid());return v_result;end $$;

create or replace function public.add_mobile_incident_timeline(p_incident_id uuid,p_phase text,p_description text,p_occurred_at timestamptz,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$declare r public.incident_reports%rowtype;v_id uuid;v_existing jsonb;v_result jsonb;begin select * into r from public.incident_reports where id=p_incident_id for update;if r.id is null or not public.mobile_incident_can_investigate(r.id) then raise exception 'forbidden' using errcode='42501';end if;v_existing:=public.mobile_incident_mutation_once(r.organization_id,r.id,p_client_mutation_id,'add_timeline');if v_existing is not null then return v_existing;end if;if p_phase not in('pre_incident','incident','initial_response','follow_up') or length(btrim(coalesce(p_description,'')))<3 then raise exception 'invalid_timeline' using errcode='22023';end if;insert into public.incident_timeline_entries(report_id,organization_id,phase,description,occurred_at,source_user_id)values(r.id,r.organization_id,p_phase,btrim(p_description),p_occurred_at,auth.uid())returning id into v_id;v_result:=jsonb_build_object('id',v_id);insert into public.incident_mutation_events(organization_id,report_id,client_mutation_id,operation,result,actor_id)values(r.organization_id,r.id,p_client_mutation_id,'add_timeline',v_result,auth.uid());return v_result;end $$;

create or replace function public.add_mobile_incident_finding(p_incident_id uuid,p_observation text,p_classification text,p_work_area text,p_evidence_attachment_ids uuid[],p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$declare r public.incident_reports%rowtype;v_id uuid;v_result jsonb;begin select * into r from public.incident_reports where id=p_incident_id for update;if r.id is null or not public.mobile_incident_can_investigate(r.id) then raise exception 'forbidden' using errcode='42501';end if;if length(btrim(coalesce(p_observation,'')))<3 then raise exception 'finding_required' using errcode='22023';end if;if exists(select 1 from unnest(coalesce(p_evidence_attachment_ids,'{}'))e where not exists(select 1 from public.incident_attachments a where a.id=e and a.report_id=r.id)) then raise exception 'invalid_evidence' using errcode='42501';end if;insert into public.incident_findings(report_id,organization_id,observation,classification,work_area,evidence_attachment_ids,created_by)values(r.id,r.organization_id,btrim(p_observation),p_classification,nullif(btrim(coalesce(p_work_area,'')),''),coalesce(p_evidence_attachment_ids,'{}'),auth.uid())returning id into v_id;v_result:=jsonb_build_object('id',v_id);insert into public.incident_mutation_events(organization_id,report_id,client_mutation_id,operation,result,actor_id)values(r.organization_id,r.id,p_client_mutation_id,'add_finding',v_result,auth.uid());return v_result;exception when unique_violation then select result into v_result from public.incident_mutation_events where organization_id=r.organization_id and client_mutation_id=p_client_mutation_id;return v_result;end $$;

create or replace function public.create_mobile_incident_action(p_incident_id uuid,p_finding_id uuid,p_title text,p_description text,p_assigned_user_id uuid,p_due_date date,p_priority text,p_is_mandatory boolean,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$declare r public.incident_reports%rowtype;v_id uuid;v_result jsonb;begin select * into r from public.incident_reports where id=p_incident_id for update;if r.id is null or not public.mobile_incident_can_investigate(r.id) then raise exception 'forbidden' using errcode='42501';end if;if p_due_date<current_date then raise exception 'past_due_date' using errcode='22023';end if;if not exists(select 1 from public.profiles p where p.id=p_assigned_user_id and p.organization_id=r.organization_id and coalesce(p.is_active,true)) then raise exception 'invalid_assignee' using errcode='42501';end if;if p_finding_id is not null and not exists(select 1 from public.incident_findings f where f.id=p_finding_id and f.report_id=r.id) then raise exception 'invalid_finding' using errcode='42501';end if;insert into public.incident_actions(report_id,user_id,organization_id,action_title,description,assigned_user_id,owner_name,due_date,priority,finding_id,is_mandatory)select r.id,auth.uid(),r.organization_id,btrim(p_title),nullif(btrim(coalesce(p_description,'')),''),p_assigned_user_id,p.full_name,p_due_date,p_priority,p_finding_id,coalesce(p_is_mandatory,true) from public.profiles p where p.id=p_assigned_user_id returning id into v_id;update public.incident_reports set status='action_required',version=version+1 where id=r.id and status='investigating';perform public.mobile_incident_notify(r.id,p_assigned_user_id,'incident_action_assigned:'||v_id,'Yeni olay inceleme aksiyonu',btrim(p_title));v_result:=jsonb_build_object('id',v_id);insert into public.incident_mutation_events(organization_id,report_id,client_mutation_id,operation,result,actor_id)values(r.organization_id,r.id,p_client_mutation_id,'create_action',v_result,auth.uid());return v_result;exception when unique_violation then select result into v_result from public.incident_mutation_events where organization_id=r.organization_id and client_mutation_id=p_client_mutation_id;return v_result;end $$;

create or replace function public.transition_mobile_incident_action(p_action_id uuid,p_operation text,p_expected_version integer,p_note text,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.incident_actions%rowtype;r public.incident_reports%rowtype;v_result jsonb;v_existing jsonb;
begin select * into a from public.incident_actions where id=p_action_id for update;select * into r from public.incident_reports where id=a.report_id for update;
 if a.id is null or not public.mobile_incident_can_view(r.id) then raise exception 'forbidden' using errcode='42501';end if;
 v_existing:=public.mobile_incident_mutation_once(r.organization_id,r.id,p_client_mutation_id,'action_'||p_operation);if v_existing is not null then return v_existing;end if;
 if a.version<>p_expected_version then raise exception 'version_conflict' using errcode='40001';end if;
 if p_operation='start' and a.status='open' and a.assigned_user_id=auth.uid() then update public.incident_actions set status='in_progress',version=version+1 where id=a.id;
 elsif p_operation='request_completion' and a.status='in_progress' and a.assigned_user_id=auth.uid() then if length(btrim(coalesce(p_note,'')))<3 then raise exception 'completion_note_required' using errcode='22023';end if;update public.incident_actions set completion_requested_at=now(),completion_requested_by=auth.uid(),notes=concat_ws(E'\n',notes,p_note),version=version+1 where id=a.id;
 elsif p_operation='verify' and a.status='in_progress' and a.completion_requested_at is not null and public.mobile_incident_can_investigate(r.id) then update public.incident_actions set status='completed',verified_at=now(),verified_by=auth.uid(),version=version+1 where id=a.id;
 else raise exception 'invalid_action_transition' using errcode='23514';end if;
 insert into public.incident_activity_logs(report_id,organization_id,actor_id,event_type,metadata)values(r.id,r.organization_id,auth.uid(),'incident_action_'||p_operation,jsonb_build_object('actionId',a.id,'note',p_note));
 if p_operation='request_completion' then perform public.mobile_incident_notify(r.id,coalesce(r.assigned_profile_id,r.user_id),'incident_action_completion:'||a.id||':'||a.version,'Aksiyon doğrulama bekliyor',a.action_title);elsif p_operation='verify' then perform public.mobile_incident_notify(r.id,a.assigned_user_id,'incident_action_verified:'||a.id||':'||a.version,'Aksiyon doğrulandı',a.action_title);end if;
 v_result:=jsonb_build_object('actionId',a.id,'version',a.version+1);insert into public.incident_mutation_events(organization_id,report_id,client_mutation_id,operation,result,actor_id)values(r.organization_id,r.id,p_client_mutation_id,'action_'||p_operation,v_result,auth.uid());return v_result;
end $$;

create or replace function public.guard_incident_initial_report_fields()
returns trigger language plpgsql set search_path=public as $$begin
 if current_setting('app.incident_authorized_correction',true)<>'on' and (new.incident_type,new.company_id,new.title,new.description,new.incident_date,new.location,new.affected_person,new.affected_employee_id,new.dangerous_condition,new.possible_outcome) is distinct from (old.incident_type,old.company_id,old.title,old.description,old.incident_date,old.location,old.affected_person,old.affected_employee_id,old.dangerous_condition,old.possible_outcome) then raise exception 'initial_report_is_immutable' using errcode='42501';end if;return new;end $$;
drop trigger if exists trg_guard_incident_initial_report_fields on public.incident_reports;
create trigger trg_guard_incident_initial_report_fields before update on public.incident_reports for each row execute function public.guard_incident_initial_report_fields();

create or replace function public.correct_mobile_incident_initial_report(p_incident_id uuid,p_field_name text,p_new_value text,p_reason text,p_expected_version integer,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$declare r public.incident_reports%rowtype;v_old text;v_result jsonb;begin select * into r from public.incident_reports where id=p_incident_id for update;if r.id is null or not public.mobile_incident_can_investigate(r.id) or public.mobile_incident_role(r.organization_id) not in('owner','admin','operations_manager','inspector') then raise exception 'forbidden' using errcode='42501';end if;if r.version<>p_expected_version then raise exception 'version_conflict' using errcode='40001';end if;if p_field_name not in('title','description','location') or length(btrim(coalesce(p_new_value,'')))<3 or length(btrim(coalesce(p_reason,'')))<3 then raise exception 'invalid_correction' using errcode='22023';end if;v_old:=case p_field_name when'title'then r.title when'description'then r.description when'location'then r.location end;perform set_config('app.incident_authorized_correction','on',true);update public.incident_reports set title=case when p_field_name='title'then btrim(p_new_value)else title end,description=case when p_field_name='description'then btrim(p_new_value)else description end,location=case when p_field_name='location'then btrim(p_new_value)else location end,version=version+1 where id=r.id;insert into public.incident_report_corrections(report_id,organization_id,actor_id,field_name,old_value,new_value,reason)values(r.id,r.organization_id,auth.uid(),p_field_name,to_jsonb(v_old),to_jsonb(btrim(p_new_value)),btrim(p_reason));v_result:=jsonb_build_object('incidentId',r.id,'version',r.version+1);insert into public.incident_mutation_events(organization_id,report_id,client_mutation_id,operation,result,actor_id)values(r.organization_id,r.id,p_client_mutation_id,'correct_initial_report',v_result,auth.uid());return v_result;exception when unique_violation then select result into v_result from public.incident_mutation_events where organization_id=r.organization_id and client_mutation_id=p_client_mutation_id;return v_result;end $$;

-- Conversion RPCs deliberately reuse the verified Phase 2C services at runtime.
-- They fail closed when those pending migrations are not deployed.
create or replace function public.convert_mobile_incident_finding_to_risk(p_finding_id uuid,p_payload jsonb,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$declare f public.incident_findings%rowtype;r public.incident_reports%rowtype;c uuid;v jsonb;begin select * into f from public.incident_findings where id=p_finding_id for update;select * into r from public.incident_reports where id=f.report_id;if f.id is null or not public.mobile_incident_can_investigate(r.id) then raise exception 'forbidden' using errcode='42501';end if;select company.id into c from public.companies company join public.isgkatip_companies legacy on legacy.org_id=company.organization_id and (legacy.sgk_no=company.tax_number or legacy.sgk_no=company.id::text) where legacy.id=r.company_id and company.organization_id=r.organization_id limit 1;if c is null or to_regprocedure('public.submit_mobile_risk(uuid,uuid,text,text,text,numeric,numeric,numeric,text,text)') is null then raise exception 'risk_dependency_not_deployed' using errcode='55000';end if;execute 'select public.submit_mobile_risk($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)' into v using p_client_mutation_id,c,p_payload->>'department',p_payload->>'hazard',p_payload->>'risk',(p_payload->>'probability')::numeric,(p_payload->>'frequency')::numeric,(p_payload->>'severity')::numeric,p_payload->>'proposedControls',p_payload->>'photoPath';insert into public.incident_finding_conversions(finding_id,organization_id,conversion_type,risk_assessment_id,risk_item_id,client_mutation_id,created_by)values(f.id,r.organization_id,'risk',(v->>'riskAssessmentId')::uuid,(v->>'riskItemId')::uuid,p_client_mutation_id,auth.uid())on conflict(organization_id,client_mutation_id)do nothing;return v;end $$;

create or replace function public.convert_mobile_incident_finding_to_capa(p_finding_id uuid,p_payload jsonb,p_client_mutation_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$declare f public.incident_findings%rowtype;r public.incident_reports%rowtype;c uuid;v_id uuid;v jsonb;v_access record;v_assignee text;begin select * into f from public.incident_findings where id=p_finding_id for update;select * into r from public.incident_reports where id=f.report_id;if f.id is null or not public.mobile_incident_can_investigate(r.id) then raise exception 'forbidden' using errcode='42501';end if;if exists(select 1 from public.incident_finding_conversions x join public.capa_records cr on cr.id=x.capa_id where x.finding_id=f.id and x.conversion_type='capa' and cr.status not in('Tamamlandı','İptal')) then raise exception 'active_capa_exists' using errcode='23505';end if;select company.id into c from public.companies company join public.isgkatip_companies legacy on legacy.org_id=company.organization_id and (legacy.sgk_no=company.tax_number or legacy.sgk_no=company.id::text) where legacy.id=r.company_id and company.organization_id=r.organization_id limit 1;if c is null or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='capa_records' and column_name='client_mutation_id') then raise exception 'capa_dependency_not_deployed' using errcode='55000';end if;select * into v_access from public.check_feature_access_for_org(r.organization_id,'capa.count') limit 1;if not coalesce(v_access.allowed,false) then raise exception 'feature_limit_denied' using errcode='42501';end if;if (p_payload->>'deadline')::date<current_date or p_payload->>'priority' not in('Kritik','Yüksek','Orta','Düşük') then raise exception 'invalid_capa_fields' using errcode='22023';end if;select coalesce(nullif(p.full_name,''),p.email) into v_assignee from public.profiles p join public.organization_members m on m.user_id=p.id and m.organization_id=r.organization_id and m.status='active' where p.id=(p_payload->>'assignedUserId')::uuid and coalesce(p.is_active,true);if v_assignee is null then raise exception 'invalid_assignee' using errcode='42501';end if;execute 'insert into public.capa_records(org_id,user_id,company_id,non_conformity,root_cause,corrective_action,assigned_person,assigned_user_id,deadline,priority,status,notes,client_mutation_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,''Açık'',$11,$12) returning id' into v_id using r.organization_id,auth.uid(),c,f.observation,'Olay inceleme bulgusu',p_payload->>'correctiveAction',v_assignee,(p_payload->>'assignedUserId')::uuid,(p_payload->>'deadline')::date,p_payload->>'priority',p_payload->>'notes',p_client_mutation_id;insert into public.incident_finding_conversions(finding_id,organization_id,conversion_type,capa_id,client_mutation_id,created_by)values(f.id,r.organization_id,'capa',v_id,p_client_mutation_id,auth.uid());v:=jsonb_build_object('capaId',v_id);return v;exception when unique_violation then select jsonb_build_object('capaId',x.capa_id) into v from public.incident_finding_conversions x where x.organization_id=r.organization_id and x.client_mutation_id=p_client_mutation_id;return v;end $$;

revoke all on function public.get_mobile_incident_investigation(uuid),public.mobile_incident_mutation_once(uuid,uuid,uuid,text),public.mobile_incident_notify(uuid,uuid,text,text,text),public.transition_mobile_incident_investigation(uuid,text,integer,text,uuid),public.save_mobile_incident_causes(uuid,text,text,text,text,text,jsonb,integer,uuid),public.add_mobile_incident_timeline(uuid,text,text,timestamptz,uuid),public.add_mobile_incident_finding(uuid,text,text,text,uuid[],uuid),public.create_mobile_incident_action(uuid,uuid,text,text,uuid,date,text,boolean,uuid),public.transition_mobile_incident_action(uuid,text,integer,text,uuid),public.correct_mobile_incident_initial_report(uuid,text,text,text,integer,uuid),public.convert_mobile_incident_finding_to_risk(uuid,jsonb,uuid),public.convert_mobile_incident_finding_to_capa(uuid,jsonb,uuid) from public,anon;
grant execute on function public.get_mobile_incident_investigation(uuid),public.transition_mobile_incident_investigation(uuid,text,integer,text,uuid),public.save_mobile_incident_causes(uuid,text,text,text,text,text,jsonb,integer,uuid),public.add_mobile_incident_timeline(uuid,text,text,timestamptz,uuid),public.add_mobile_incident_finding(uuid,text,text,text,uuid[],uuid),public.create_mobile_incident_action(uuid,uuid,text,text,uuid,date,text,boolean,uuid),public.transition_mobile_incident_action(uuid,text,integer,text,uuid),public.correct_mobile_incident_initial_report(uuid,text,text,text,integer,uuid),public.convert_mobile_incident_finding_to_risk(uuid,jsonb,uuid),public.convert_mobile_incident_finding_to_capa(uuid,jsonb,uuid) to authenticated;

commit;
