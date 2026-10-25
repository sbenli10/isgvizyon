begin;

alter table public.risk_assessments
  add column if not exists org_id uuid references public.organizations(id) on delete restrict,
  add column if not exists client_mutation_id uuid,
  add column if not exists source text;

alter table public.risk_items
  add column if not exists source_inspection_id uuid references public.inspections(id) on delete set null,
  add column if not exists source_field_id text;

alter table public.capa_records
  add column if not exists client_mutation_id uuid,
  add column if not exists assigned_user_id uuid references public.profiles(id) on delete restrict,
  add column if not exists source_inspection_id uuid references public.inspections(id) on delete restrict,
  add column if not exists source_field_id text,
  add column if not exists source_risk_item_id uuid references public.risk_items(id) on delete set null;

create unique index if not exists idx_risk_assessments_org_client_mutation
  on public.risk_assessments(org_id, user_id, client_mutation_id)
  where client_mutation_id is not null;
create unique index if not exists idx_capa_org_client_mutation
  on public.capa_records(org_id, user_id, client_mutation_id)
  where client_mutation_id is not null;
create unique index if not exists idx_capa_one_active_inspection_field
  on public.capa_records(org_id, source_inspection_id, source_field_id)
  where source_inspection_id is not null and source_field_id is not null and status in ('Açık', 'Devam Ediyor');
create index if not exists idx_risk_assessments_org_created on public.risk_assessments(org_id, created_at desc);
create index if not exists idx_capa_org_created on public.capa_records(org_id, created_at desc);

create table if not exists public.risk_activity_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  risk_assessment_id uuid not null references public.risk_assessments(id) on delete cascade,
  risk_item_id uuid references public.risk_items(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  action_type text not null,
  title text not null,
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.risk_activity_logs enable row level security;

drop policy if exists "Mobile active workspace risk reads" on public.risk_assessments;
create policy "Mobile active workspace risk reads" on public.risk_assessments for select to authenticated
  using ((org_id is not null and public.is_active_workspace_member(org_id)) or (org_id is null and user_id=auth.uid()));
drop policy if exists "Risk reads require active workspace" on public.risk_assessments;
create policy "Risk reads require active workspace" on public.risk_assessments as restrictive for select to authenticated
  using ((org_id is not null and public.is_active_workspace_member(org_id)) or (org_id is null and user_id=auth.uid()));

drop policy if exists "Risk item reads require active workspace" on public.risk_items;
create policy "Risk item reads require active workspace" on public.risk_items as restrictive for select to authenticated
  using (exists(select 1 from public.risk_assessments ra where ra.id=risk_items.assessment_id and ((ra.org_id is not null and public.is_active_workspace_member(ra.org_id)) or (ra.org_id is null and ra.user_id=auth.uid()))));

drop policy if exists "Mobile active workspace CAPA reads" on public.capa_records;
create policy "Mobile active workspace CAPA reads" on public.capa_records for select to authenticated using (public.is_active_workspace_member(org_id));
drop policy if exists "CAPA reads require active workspace" on public.capa_records;
create policy "CAPA reads require active workspace" on public.capa_records as restrictive for select to authenticated using (public.is_active_workspace_member(org_id));
drop policy if exists "CAPA history reads require active workspace" on public.capa_activity_logs;
create policy "CAPA history reads require active workspace" on public.capa_activity_logs as restrictive for select to authenticated using (org_id is not null and public.is_active_workspace_member(org_id));
create policy "Active workspace members view risk history" on public.risk_activity_logs for select to authenticated using (public.is_active_workspace_member(org_id));

drop policy if exists "Mobile risk photos active workspace" on storage.objects;
create policy "Mobile risk photos active workspace" on storage.objects as restrictive for all to authenticated
  using (bucket_id<>'risk-item-photos' or array_length(storage.foldername(name),1)<4 or (split_part(name,'/',1)=auth.uid()::text and split_part(name,'/',2)~*'^[0-9a-f-]{36}$' and public.is_active_workspace_member(split_part(name,'/',2)::uuid)))
  with check (bucket_id<>'risk-item-photos' or array_length(storage.foldername(name),1)<4 or (split_part(name,'/',1)=auth.uid()::text and split_part(name,'/',2)~*'^[0-9a-f-]{36}$' and public.is_active_workspace_member(split_part(name,'/',2)::uuid)));
drop policy if exists "Mobile CAPA evidence active workspace" on storage.objects;
create policy "Mobile CAPA evidence active workspace" on storage.objects as restrictive for all to authenticated
  using (bucket_id<>'capa-evidence' or (case when split_part(name,'/',1)~*'^[0-9a-f-]{36}$' then public.is_active_workspace_member(split_part(name,'/',1)::uuid) when split_part(name,'/',2)~*'^[0-9a-f-]{36}$' then public.is_active_workspace_member(split_part(name,'/',2)::uuid) else false end))
  with check (bucket_id<>'capa-evidence' or (case when split_part(name,'/',1)~*'^[0-9a-f-]{36}$' then public.is_active_workspace_member(split_part(name,'/',1)::uuid) when split_part(name,'/',2)~*'^[0-9a-f-]{36}$' then public.is_active_workspace_member(split_part(name,'/',2)::uuid) else false end));
drop policy if exists "Active workspace members manage mobile CAPA evidence" on storage.objects;
create policy "Active workspace members manage mobile CAPA evidence" on storage.objects for all to authenticated
  using (bucket_id='capa-evidence' and split_part(name,'/',1)~*'^[0-9a-f-]{36}$' and public.is_active_workspace_member(split_part(name,'/',1)::uuid))
  with check (bucket_id='capa-evidence' and split_part(name,'/',1)~*'^[0-9a-f-]{36}$' and public.is_active_workspace_member(split_part(name,'/',1)::uuid));
drop policy if exists "Active workspace members manage mobile CAPA evidence" on storage.objects;
create policy "Active workspace members manage mobile CAPA evidence" on storage.objects for all to authenticated
  using (bucket_id='capa-evidence' and public.is_active_workspace_member(nullif(split_part(name,'/',1),'')::uuid))
  with check (bucket_id='capa-evidence' and public.is_active_workspace_member(nullif(split_part(name,'/',1),'')::uuid));

create or replace function public.submit_mobile_risk(
  p_client_mutation_id uuid, p_company_id uuid, p_department text, p_hazard text, p_risk text,
  p_probability numeric, p_frequency numeric, p_severity numeric, p_proposed_controls text,
  p_photo_path text default null
) returns jsonb language plpgsql security definer set search_path=public,storage as $$
declare
  v_user uuid:=auth.uid(); v_org uuid; v_profile public.profiles%rowtype; v_existing public.risk_assessments%rowtype;
  v_assessment public.risk_assessments%rowtype; v_item public.risk_items%rowtype; v_score numeric; v_class text; v_access record;
begin
  if v_user is null then raise exception 'Not authenticated'; end if;
  if p_client_mutation_id is null then raise exception 'clientMutationId is required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('risk:'||p_client_mutation_id::text,0));
  v_org:=public.get_active_workspace_id();
  select * into v_profile from public.profiles where id=v_user;
  if not found or coalesce(v_profile.is_active,true)=false then raise exception 'Profile is not active'; end if;
  if v_org is null or not public.is_active_workspace_member(v_org) then raise exception 'Active organization membership required'; end if;
  select * into v_existing from public.risk_assessments where org_id=v_org and user_id=v_user and client_mutation_id=p_client_mutation_id limit 1;
  if found then return jsonb_build_object('riskAssessmentId',v_existing.id,'alreadyExisted',true); end if;
  if not exists(select 1 from public.companies c where c.id=p_company_id and c.organization_id=v_org and coalesce(c.is_active,true)) then raise exception 'Company is not accessible'; end if;
  select * into v_access from public.check_feature_access_for_org(v_org,'risk_assessments.count') limit 1;
  if not coalesce(v_access.allowed,false) then raise exception 'Feature limit denied: %',coalesce(v_access.reason,'not_allowed'); end if;
  if nullif(btrim(p_hazard),'') is null or nullif(btrim(p_risk),'') is null or nullif(btrim(p_proposed_controls),'') is null then raise exception 'Required risk fields are missing'; end if;
  if p_probability<>all(array[10,6,3,1,0.5,0.2]::numeric[]) or p_frequency<>all(array[10,6,3,2,1,0.5]::numeric[]) or p_severity<>all(array[100,40,15,7,3,1]::numeric[]) then raise exception 'Fine-Kinney scale value is invalid'; end if;
  v_score:=p_probability*p_frequency*p_severity;
  v_class:=case when v_score>400 then 'Çok Yüksek' when v_score>=200 then 'Yüksek' when v_score>=70 then 'Önemli' when v_score>=20 then 'Olası' else 'Kabul Edilebilir' end;
  if p_photo_path is not null and not exists(select 1 from storage.objects o where o.bucket_id='risk-item-photos' and o.name=p_photo_path and split_part(o.name,'/',1)=v_user::text and split_part(o.name,'/',2)=v_org::text and split_part(o.name,'/',3)=p_client_mutation_id::text and lower(coalesce(o.metadata->>'mimetype',''))='image/jpeg' and coalesce((o.metadata->>'size')::bigint,0) between 1 and 5242880) then raise exception 'Photo path or metadata is invalid'; end if;
  insert into public.risk_assessments(org_id,user_id,company_id,assessment_name,assessment_date,department,assessor_name,method,status,source,client_mutation_id)
  values(v_org,v_user,p_company_id,left(btrim(p_hazard),180),current_date,nullif(btrim(coalesce(p_department,'')),''),coalesce(nullif(v_profile.full_name,''),v_profile.email),'Fine-Kinney','completed','mobile_risk_report',p_client_mutation_id) returning * into v_assessment;
  insert into public.risk_items(assessment_id,item_number,department,hazard,risk,probability_1,frequency_1,severity_1,score_1,risk_class_1,probability,frequency,severity,score,risk_class,proposed_controls,responsible_person,status,is_from_library,sort_order,photo_url)
  values(v_assessment.id,1,nullif(btrim(coalesce(p_department,'')),''),btrim(p_hazard),btrim(p_risk),p_probability,p_frequency,p_severity,v_score,v_class,p_probability,p_frequency,p_severity,v_score,v_class,btrim(p_proposed_controls),coalesce(nullif(v_profile.full_name,''),v_profile.email),'open',false,0,case when p_photo_path is null then null else 'storage://risk-item-photos/'||p_photo_path end) returning * into v_item;
  insert into public.risk_activity_logs(org_id,risk_assessment_id,risk_item_id,user_id,action_type,title,description,metadata) values(v_org,v_assessment.id,v_item.id,v_user,'created','Mobil risk bildirimi oluşturuldu',btrim(p_hazard),jsonb_build_object('score',v_score,'riskClass',v_class));
  return jsonb_build_object('riskAssessmentId',v_assessment.id,'riskItemId',v_item.id,'score',v_score,'riskClass',v_class,'alreadyExisted',false);
end $$;

create or replace function public.list_active_workspace_assignees()
returns table(user_id uuid, full_name text, role text) language sql stable security definer set search_path=public as $$
  select p.id, coalesce(nullif(p.full_name,''),p.email), om.role
  from public.organization_members om join public.profiles p on p.id=om.user_id
  where om.organization_id=public.get_active_workspace_id() and om.status='active' and coalesce(p.is_active,true)
    and public.is_active_workspace_member(om.organization_id)
  order by coalesce(nullif(p.full_name,''),p.email)
$$;

create or replace function public.list_mobile_risks(
  p_search text default null, p_risk_class text default null, p_company_id uuid default null,
  p_offset integer default 0, p_limit integer default 20
) returns table(
  id uuid, company_id uuid, assessment_name text, assessment_date date, status text,
  created_at timestamptz, user_id uuid, score numeric, risk_class text, total_count bigint
) language sql stable security definer set search_path=public as $$
  select ra.id,ra.company_id,ra.assessment_name,ra.assessment_date,ra.status,ra.created_at,ra.user_id,
    ri.score_1,ri.risk_class_1,count(*) over()
  from public.risk_assessments ra
  join lateral (
    select item.score_1,item.risk_class_1,item.hazard,item.risk
    from public.risk_items item where item.assessment_id=ra.id order by item.item_number limit 1
  ) ri on true
  where ra.org_id=public.get_active_workspace_id() and public.is_active_workspace_member(ra.org_id)
    and coalesce(ra.is_deleted,false)=false
    and (p_company_id is null or ra.company_id=p_company_id)
    and (nullif(btrim(coalesce(p_risk_class,'')),'') is null or ri.risk_class_1=p_risk_class)
    and (nullif(btrim(coalesce(p_search,'')),'') is null or ra.assessment_name ilike '%'||btrim(p_search)||'%' or ri.hazard ilike '%'||btrim(p_search)||'%' or ri.risk ilike '%'||btrim(p_search)||'%')
  order by ra.created_at desc
  offset greatest(coalesce(p_offset,0),0) limit least(greatest(coalesce(p_limit,20),1),50)
$$;

create or replace function public.submit_mobile_capa_from_inspection(
  p_client_mutation_id uuid, p_inspection_id uuid, p_field_id text, p_non_conformity text,
  p_corrective_action text, p_assigned_user_id uuid, p_deadline date, p_priority text,
  p_notes text default null, p_evidence_path text default null
) returns jsonb language plpgsql security definer set search_path=public,storage as $$
declare
  v_user uuid:=auth.uid(); v_org uuid; v_profile public.profiles%rowtype; v_assignee public.profiles%rowtype;
  v_inspection public.inspections%rowtype; v_template public.inspection_templates%rowtype; v_fields jsonb; v_field jsonb;
  v_existing public.capa_records%rowtype; v_capa public.capa_records%rowtype; v_access record; v_source_photo text;
begin
  if v_user is null then raise exception 'Not authenticated'; end if;
  if p_client_mutation_id is null then raise exception 'clientMutationId is required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('capa:'||p_client_mutation_id::text,0));
  v_org:=public.get_active_workspace_id(); select * into v_profile from public.profiles where id=v_user;
  if not found or coalesce(v_profile.is_active,true)=false then raise exception 'Profile is not active'; end if;
  if v_org is null or not public.is_active_workspace_member(v_org) then raise exception 'Active organization membership required'; end if;
  select * into v_existing from public.capa_records where org_id=v_org and user_id=v_user and client_mutation_id=p_client_mutation_id limit 1;
  if found then return jsonb_build_object('capaId',v_existing.id,'alreadyExisted',true); end if;
  select * into v_inspection from public.inspections where id=p_inspection_id and org_id=v_org and status in ('completed','in_progress'); if not found then raise exception 'Inspection is not accessible'; end if;
  select * into v_template from public.inspection_templates where id=v_inspection.template_id and org_id=v_org; if not found then raise exception 'Inspection template is not accessible'; end if;
  if not exists(select 1 from public.companies c where c.id=v_inspection.company_id and c.organization_id=v_org) then raise exception 'Company is not accessible'; end if;
  v_fields:=v_template.fields_json; if jsonb_typeof(v_fields)='string' then v_fields:=(v_fields#>>'{}')::jsonb; end if;
  select value into v_field from jsonb_array_elements(v_fields) where value->>'id'=p_field_id limit 1;
  if v_field is null or v_field->>'type'<>'compliance-switch' or jsonb_typeof(v_inspection.answers->p_field_id)<>'boolean' or (v_inspection.answers->>p_field_id)::boolean<>false then raise exception 'Inspection item is not a verified non-conformity'; end if;
  if exists(select 1 from public.capa_records where org_id=v_org and source_inspection_id=p_inspection_id and source_field_id=p_field_id and status in ('Açık','Devam Ediyor')) then raise exception 'An active CAPA already exists for this non-conformity'; end if;
  select p.* into v_assignee from public.profiles p join public.organization_members om on om.user_id=p.id and om.organization_id=v_org and om.status='active' where p.id=p_assigned_user_id and coalesce(p.is_active,true); if not found then raise exception 'Assignee is not an active organization member'; end if;
  select * into v_access from public.check_feature_access_for_org(v_org,'capa.count') limit 1; if not coalesce(v_access.allowed,false) then raise exception 'Feature limit denied: %',coalesce(v_access.reason,'not_allowed'); end if;
  if nullif(btrim(p_non_conformity),'') is null or nullif(btrim(p_corrective_action),'') is null or p_deadline<current_date then raise exception 'Required CAPA fields are missing or deadline is in the past'; end if;
  if p_priority not in ('Kritik','Yüksek','Orta','Düşük') then raise exception 'CAPA priority is invalid'; end if;
  if p_evidence_path is not null and not exists(select 1 from storage.objects o where o.bucket_id='capa-evidence' and o.name=p_evidence_path and split_part(o.name,'/',1)=v_org::text and split_part(o.name,'/',2)=v_user::text and split_part(o.name,'/',3)=p_client_mutation_id::text and lower(coalesce(o.metadata->>'mimetype',''))='image/jpeg' and coalesce((o.metadata->>'size')::bigint,0) between 1 and 5242880) then raise exception 'Evidence path or metadata is invalid'; end if;
  select value into v_source_photo from jsonb_array_elements_text(coalesce(v_inspection.media_urls,'[]'::jsonb)) limit 1;
  insert into public.capa_records(org_id,user_id,company_id,non_conformity,root_cause,corrective_action,assigned_person,assigned_user_id,deadline,status,priority,notes,media_urls,client_mutation_id,source_inspection_id,source_field_id)
  values(v_org,v_user,v_inspection.company_id,btrim(p_non_conformity),'Denetim uygunsuzluğu',btrim(p_corrective_action),coalesce(nullif(v_assignee.full_name,''),v_assignee.email),p_assigned_user_id,p_deadline,'Açık',p_priority,nullif(btrim(coalesce(p_notes,'')),''),case when p_evidence_path is not null then jsonb_build_array('storage://capa-evidence/'||p_evidence_path) when v_source_photo is not null then jsonb_build_array(case when v_source_photo like 'storage://%' then v_source_photo else 'storage://inspection-photos/'||v_source_photo end) else '[]'::jsonb end,p_client_mutation_id,p_inspection_id,p_field_id) returning * into v_capa;
  insert into public.capa_activity_logs(org_id,user_id,company_id,capa_record_id,action_type,title,description,metadata) values(v_org,v_user,v_inspection.company_id,v_capa.id,'created','Denetim uygunsuzluğundan DÖF oluşturuldu',btrim(p_non_conformity),jsonb_build_object('inspectionId',p_inspection_id,'fieldId',p_field_id,'assignedUserId',p_assigned_user_id));
  insert into public.notifications(user_id,type,category,title,message,priority,related_id,related_table,action_label,action_url,metadata) values(p_assigned_user_id,'assignment','capa','Yeni DÖF görevi',left(btrim(p_non_conformity),240),case when p_priority='Kritik' then 'high' else 'normal' end,v_capa.id,'capa_records','DÖF ayrıntısını aç','/capa',jsonb_build_object('capaId',v_capa.id,'organizationId',v_org));
  return jsonb_build_object('capaId',v_capa.id,'alreadyExisted',false);
end $$;

revoke all on function public.submit_mobile_risk(uuid,uuid,text,text,text,numeric,numeric,numeric,text,text) from public,anon;
grant execute on function public.submit_mobile_risk(uuid,uuid,text,text,text,numeric,numeric,numeric,text,text) to authenticated;
revoke all on function public.list_active_workspace_assignees() from public,anon;
grant execute on function public.list_active_workspace_assignees() to authenticated;
revoke all on function public.list_mobile_risks(text,text,uuid,integer,integer) from public,anon;
grant execute on function public.list_mobile_risks(text,text,uuid,integer,integer) to authenticated;
revoke all on function public.submit_mobile_capa_from_inspection(uuid,uuid,text,text,text,uuid,date,text,text,text) from public,anon;
grant execute on function public.submit_mobile_capa_from_inspection(uuid,uuid,text,text,text,uuid,date,text,text,text) to authenticated;
grant select on public.risk_activity_logs to authenticated;

commit;
