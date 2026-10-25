begin;

alter table public.inspections
  add column if not exists company_id uuid references public.companies(id) on delete restrict,
  add column if not exists template_id uuid references public.inspection_templates(id) on delete restrict,
  add column if not exists inspection_date date,
  add column if not exists inspector_name text,
  add column if not exists inspection_number text,
  add column if not exists client_mutation_id uuid;

create unique index if not exists idx_inspections_org_client_mutation
  on public.inspections(org_id, user_id, client_mutation_id) where client_mutation_id is not null;
create unique index if not exists idx_inspections_org_number
  on public.inspections(org_id, inspection_number) where inspection_number is not null;
create index if not exists idx_inspections_org_status_created
  on public.inspections(org_id, status, created_at desc);
create index if not exists idx_inspections_org_company_created
  on public.inspections(org_id, company_id, created_at desc);

create table if not exists public.inspection_status_history (
  id uuid primary key default gen_random_uuid(), inspection_id uuid not null references public.inspections(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade, from_status text, to_status text not null,
  changed_by uuid not null references public.profiles(id) on delete restrict, created_at timestamptz not null default now()
);
alter table public.inspection_status_history enable row level security;

drop policy if exists "Active workspace members can view inspections" on public.inspections;
create policy "Active workspace members can view inspections" on public.inspections for select to authenticated using (public.is_active_workspace_member(org_id));
drop policy if exists "Inspection reads require active workspace" on public.inspections;
create policy "Inspection reads require active workspace" on public.inspections as restrictive for select to authenticated using (public.is_active_workspace_member(org_id));
drop policy if exists "Inspection writes require active workspace" on public.inspections;
create policy "Inspection writes require active workspace" on public.inspections as restrictive for all to authenticated using (public.is_active_workspace_member(org_id)) with check (public.is_active_workspace_member(org_id) and user_id=auth.uid());

drop policy if exists "Active workspace members can view inspection templates" on public.inspection_templates;
create policy "Active workspace members can view inspection templates" on public.inspection_templates for select to authenticated using (public.is_active_workspace_member(org_id));
drop policy if exists "Template reads require active workspace" on public.inspection_templates;
create policy "Template reads require active workspace" on public.inspection_templates as restrictive for select to authenticated using (public.is_active_workspace_member(org_id));

drop policy if exists "Active workspace members can view inspection history" on public.inspection_status_history;
create policy "Active workspace members can view inspection history" on public.inspection_status_history for select to authenticated using (public.is_active_workspace_member(org_id));

create or replace function public.submit_mobile_inspection(
  p_client_mutation_id uuid, p_company_id uuid, p_template_id uuid, p_location_name text,
  p_inspection_date date, p_answers jsonb, p_notes text default null, p_media_paths jsonb default '[]'::jsonb
) returns jsonb language plpgsql security definer set search_path=public,storage as $$
declare
  v_user uuid:=auth.uid(); v_org uuid; v_profile public.profiles%rowtype; v_template public.inspection_templates%rowtype;
  v_existing public.inspections%rowtype; v_inspection public.inspections%rowtype; v_fields jsonb; v_field jsonb; v_key text;
  v_number text; v_access record; v_media_count integer; v_valid_media integer;
begin
  if v_user is null then raise exception 'Not authenticated'; end if;
  if p_client_mutation_id is null then raise exception 'clientMutationId is required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_client_mutation_id::text,0));
  v_org:=public.get_active_workspace_id();
  select * into v_profile from public.profiles where id=v_user;
  if not found or coalesce(v_profile.is_active,true)=false then raise exception 'Profile is not active'; end if;
  if v_org is null or not public.is_active_workspace_member(v_org) then raise exception 'Active organization membership required'; end if;
  select * into v_existing from public.inspections where org_id=v_org and user_id=v_user and client_mutation_id=p_client_mutation_id limit 1;
  if found then return jsonb_build_object('inspectionId',v_existing.id,'inspectionNumber',v_existing.inspection_number,'alreadyExisted',true); end if;
  if not exists(select 1 from public.companies c where c.id=p_company_id and c.organization_id=v_org and coalesce(c.is_active,true)) then raise exception 'Company is not accessible'; end if;
  select * into v_template from public.inspection_templates t where t.id=p_template_id and t.org_id=v_org and coalesce(t.is_active,true);
  if not found then raise exception 'Template is not accessible'; end if;
  select * into v_access from public.check_feature_access_for_org(v_org,'inspections.count_monthly') limit 1;
  if not coalesce(v_access.allowed,false) then raise exception 'Feature limit denied: %',coalesce(v_access.reason,'not_allowed'); end if;
  if nullif(btrim(p_location_name),'') is null or p_inspection_date is null then raise exception 'Required inspection fields are missing'; end if;
  if jsonb_typeof(coalesce(p_answers,'{}'::jsonb))<>'object' then raise exception 'Answers must be an object'; end if;
  v_fields:=v_template.fields_json;
  if jsonb_typeof(v_fields)='string' then begin v_fields:=(v_fields#>>'{}')::jsonb; exception when others then raise exception 'Template fields are invalid'; end; end if;
  if jsonb_typeof(v_fields)<>'array' then raise exception 'Template fields are invalid'; end if;
  if jsonb_typeof(coalesce(p_media_paths,'[]'::jsonb))<>'array' then raise exception 'Media paths must be an array'; end if;
  v_media_count:=jsonb_array_length(coalesce(p_media_paths,'[]'::jsonb)); if v_media_count>1 then raise exception 'Photo count limit exceeded'; end if;
  for v_field in select value from jsonb_array_elements(v_fields) loop
    if coalesce((v_field->>'required')::boolean,false) then
      v_key:=v_field->>'id';
      if v_field->>'type'='evidence-photo' then if v_media_count=0 then raise exception 'Required photo is missing'; end if;
      elsif v_key is null or not coalesce(p_answers,'{}'::jsonb)?v_key or nullif(btrim(coalesce(p_answers->>v_key,'')),'') is null then raise exception 'Required answer is missing'; end if;
    end if;
  end loop;
  select count(*) into v_valid_media from jsonb_array_elements_text(coalesce(p_media_paths,'[]'::jsonb)) p(path)
  join storage.objects o on o.bucket_id='inspection-photos' and o.name=p.path
  where split_part(p.path,'/',1)=v_user::text and split_part(p.path,'/',2)=v_org::text and split_part(p.path,'/',3)=p_client_mutation_id::text
    and lower(coalesce(o.metadata->>'mimetype','')) in ('image/jpeg','image/png','image/webp','image/heic','image/heif')
    and coalesce((o.metadata->>'size')::bigint,0) between 1 and 5242880;
  if v_valid_media<>v_media_count then raise exception 'Photo path or metadata is invalid'; end if;
  v_number:='DEN-'||to_char(current_date,'YYYYMMDD')||'-'||upper(substr(replace(p_client_mutation_id::text,'-',''),1,8));
  insert into public.inspections(org_id,user_id,company_id,template_id,location_name,inspection_date,inspector_name,inspection_number,status,risk_level,notes,answers,media_urls,completed_at,client_mutation_id)
  values(v_org,v_user,p_company_id,p_template_id,btrim(p_location_name),p_inspection_date,coalesce(nullif(v_profile.full_name,''),v_profile.email),v_number,'completed','low',nullif(btrim(coalesce(p_notes,'')),''),coalesce(p_answers,'{}'::jsonb),coalesce(p_media_paths,'[]'::jsonb),now(),p_client_mutation_id)
  returning * into v_inspection;
  insert into public.inspection_status_history(inspection_id,org_id,from_status,to_status,changed_by) values(v_inspection.id,v_org,null,'completed',v_user);
  return jsonb_build_object('inspectionId',v_inspection.id,'inspectionNumber',v_number,'alreadyExisted',false);
end $$;

revoke all on function public.submit_mobile_inspection(uuid,uuid,uuid,text,date,jsonb,text,jsonb) from public,anon;
grant execute on function public.submit_mobile_inspection(uuid,uuid,uuid,text,date,jsonb,text,jsonb) to authenticated;
grant select on public.inspection_status_history to authenticated;

commit;
