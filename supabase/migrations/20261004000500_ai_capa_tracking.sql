begin;

create table if not exists public.ai_capa_analyses (
  id uuid primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  company_id uuid not null references public.companies(id) on delete restrict,
  location_text text,
  photo_paths text[] not null,
  suggestions jsonb not null,
  model_version text not null,
  analyzed_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint ai_capa_photo_count check (cardinality(photo_paths) between 1 and 4),
  constraint ai_capa_suggestions_array check (jsonb_typeof(suggestions)='array')
);

create table if not exists public.ai_capa_sources (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  analysis_id uuid not null references public.ai_capa_analyses(id) on delete restrict,
  suggestion_id uuid not null,
  capa_record_id uuid not null unique references public.capa_records(id) on delete restrict,
  source_photo_path text not null,
  model_version text not null,
  original_suggestion_hash text not null,
  user_edited boolean not null,
  final_snapshot jsonb not null,
  approved_by uuid not null references public.profiles(id) on delete restrict,
  approved_at timestamptz not null default now(),
  unique(org_id,analysis_id,suggestion_id)
);

create table if not exists public.ai_capa_batch_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete restrict,
  batch_client_mutation_id uuid not null,
  analysis_id uuid not null references public.ai_capa_analyses(id) on delete restrict,
  result jsonb not null,
  created_at timestamptz not null default now(),
  unique(org_id,user_id,batch_client_mutation_id)
);

alter table public.ai_capa_analyses enable row level security;
alter table public.ai_capa_sources enable row level security;
alter table public.ai_capa_batch_events enable row level security;

create policy "Users view scoped AI CAPA analyses" on public.ai_capa_analyses for select to authenticated
  using (user_id=auth.uid() and public.is_active_workspace_member(org_id));
create policy "Members view linked AI CAPA sources" on public.ai_capa_sources for select to authenticated
  using (public.is_active_workspace_member(org_id));
create policy "Users view own AI CAPA batches" on public.ai_capa_batch_events for select to authenticated
  using (user_id=auth.uid() and public.is_active_workspace_member(org_id));

create index if not exists idx_ai_capa_analyses_scope on public.ai_capa_analyses(org_id,user_id,analyzed_at desc);
create index if not exists idx_ai_capa_sources_analysis on public.ai_capa_sources(org_id,analysis_id);

create or replace function public.create_ai_capa_batch(
  p_company_id uuid,
  p_analysis_id uuid,
  p_batch_client_mutation_id uuid,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path=public,storage,extensions
as $$
declare
  v_user uuid:=auth.uid();
  v_org uuid:=public.get_active_workspace_id();
  v_profile public.profiles%rowtype;
  v_analysis public.ai_capa_analyses%rowtype;
  v_existing jsonb;
  v_item jsonb;
  v_original jsonb;
  v_assignee public.profiles%rowtype;
  v_capa public.capa_records%rowtype;
  v_access record;
  v_results jsonb:='[]'::jsonb;
  v_suggestion uuid;
  v_item_mutation uuid;
  v_deadline date;
  v_priority text;
  v_finding text;
  v_risk text;
  v_action text;
  v_photo text;
  v_hash text;
  v_edited boolean;
begin
  if v_user is null or p_batch_client_mutation_id is null then raise exception 'not_authenticated_or_mutation_missing' using errcode='42501';end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 20 then raise exception 'invalid_batch_items' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended('ai-capa-batch:'||p_batch_client_mutation_id::text,0));
  select result into v_existing from public.ai_capa_batch_events where org_id=v_org and user_id=v_user and batch_client_mutation_id=p_batch_client_mutation_id;
  if found then return v_existing||jsonb_build_object('duplicate',true);end if;
  select * into v_profile from public.profiles where id=v_user and coalesce(is_active,true);
  if not found or v_org is null or not public.is_active_workspace_member(v_org) then raise exception 'active_membership_required' using errcode='42501';end if;
  if not exists(select 1 from public.companies c where c.id=p_company_id and c.organization_id=v_org and coalesce(c.is_active,true)) then raise exception 'company_not_accessible' using errcode='42501';end if;
  select * into v_analysis from public.ai_capa_analyses where id=p_analysis_id and org_id=v_org and user_id=v_user and company_id=p_company_id for update;
  if not found or v_analysis.expires_at<=now() then raise exception 'analysis_not_accessible_or_expired' using errcode='42501';end if;
  select * into v_access from public.check_feature_access_for_org(v_org,'capa.count') limit 1;
  if not coalesce(v_access.allowed,false) then raise exception 'capa_feature_denied:%',coalesce(v_access.reason,'not_allowed');end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    begin v_suggestion:=(v_item->>'suggestionId')::uuid;v_item_mutation:=(v_item->>'clientMutationId')::uuid;v_deadline:=(v_item->>'deadline')::date;exception when others then raise exception 'invalid_item_identifier_or_deadline' using errcode='22023';end;
    select value into v_original from jsonb_array_elements(v_analysis.suggestions) where value->>'suggestionId'=v_suggestion::text limit 1;
    if v_original is null then raise exception 'suggestion_not_in_analysis' using errcode='22023';end if;
    if exists(select 1 from public.ai_capa_sources s where s.org_id=v_org and s.analysis_id=p_analysis_id and s.suggestion_id=v_suggestion) then raise exception 'suggestion_already_tracked' using errcode='23505';end if;
    v_finding:=btrim(coalesce(v_item->>'findingDescription',''));v_risk:=btrim(coalesce(v_item->>'riskDescription',''));v_action:=btrim(coalesce(v_item->>'correctiveAction',''));v_priority:=v_item->>'priority';v_photo:=v_original->>'sourcePhotoPath';
    if length(v_finding) not between 3 and 2000 or length(v_risk) not between 3 and 2000 or length(v_action) not between 3 and 4000 then raise exception 'required_capa_text_invalid' using errcode='22023';end if;
    if v_priority not in('Kritik','Yüksek','Orta','Düşük') or v_deadline<timezone('Europe/Istanbul',now())::date then raise exception 'priority_or_deadline_invalid' using errcode='22023';end if;
    select p.* into v_assignee from public.profiles p join public.organization_members om on om.user_id=p.id and om.organization_id=v_org and om.status='active' where p.id=(v_item->>'assignedUserId')::uuid and coalesce(p.is_active,true);
    if not found then raise exception 'assignee_not_active_member' using errcode='42501';end if;
    if v_photo is null or not(v_photo=any(v_analysis.photo_paths)) or not exists(select 1 from storage.objects o where o.bucket_id='capa-evidence' and o.name=v_photo and split_part(o.name,'/',1)=v_org::text and split_part(o.name,'/',2)=v_user::text and split_part(o.name,'/',3)='ai-capa' and split_part(o.name,'/',4)=p_analysis_id::text and lower(coalesce(o.metadata->>'mimetype','')) in('image/jpeg','image/png','image/webp') and coalesce((o.metadata->>'size')::bigint,0) between 1 and 5242880) then raise exception 'source_photo_invalid' using errcode='22023';end if;
    v_hash:=encode(digest(convert_to((v_original-'originalHash')::text,'UTF8'),'sha256'),'hex');
    v_edited:=v_finding is distinct from v_original->>'findingDescription' or v_risk is distinct from v_original->>'riskDescription' or v_action is distinct from v_original->>'correctiveAction' or v_priority is distinct from v_original->>'suggestedPriority';
    insert into public.capa_records(org_id,user_id,company_id,non_conformity,root_cause,corrective_action,assigned_person,assigned_user_id,deadline,status,priority,notes,media_urls,client_mutation_id)
    values(v_org,v_user,p_company_id,v_finding,v_risk,v_action,coalesce(nullif(v_assignee.full_name,''),v_assignee.email),v_assignee.id,v_deadline,'Açık',v_priority,'AI fotoğraf analizi önerisi kullanıcı tarafından incelenip onaylandı.',jsonb_build_array('storage://capa-evidence/'||v_photo),v_item_mutation) returning * into v_capa;
    insert into public.ai_capa_sources(org_id,analysis_id,suggestion_id,capa_record_id,source_photo_path,model_version,original_suggestion_hash,user_edited,final_snapshot,approved_by)
    values(v_org,p_analysis_id,v_suggestion,v_capa.id,v_photo,v_analysis.model_version,v_hash,v_edited,jsonb_build_object('findingDescription',v_finding,'riskDescription',v_risk,'correctiveAction',v_action,'priority',v_priority,'assignedUserId',v_assignee.id,'deadline',v_deadline),v_user);
    insert into public.capa_activity_logs(org_id,user_id,company_id,capa_record_id,action_type,title,description,metadata)
    values(v_org,v_user,p_company_id,v_capa.id,'created','AI önerisinden DÖF oluşturuldu',v_finding,jsonb_build_object('source','ai_photo_analysis','analysisId',p_analysis_id,'suggestionId',v_suggestion,'modelVersion',v_analysis.model_version,'userEdited',v_edited,'originalSuggestionHash',v_hash));
    insert into public.notifications(user_id,type,category,title,message,priority,related_id,related_table,action_label,action_url,metadata)
    values(v_assignee.id,'assignment','capa','Yeni DÖF görevi',left(v_finding,240),case when v_priority='Kritik'then'high'else'normal'end,v_capa.id,'capa_records','DÖF ayrıntısını aç','/capa',jsonb_build_object('capaId',v_capa.id,'organizationId',v_org,'source','ai_photo_analysis'));
    v_results:=v_results||jsonb_build_array(jsonb_build_object('suggestionId',v_suggestion,'capaId',v_capa.id,'capaNumber','DÖF-'||upper(left(replace(v_capa.id::text,'-',''),8))));
  end loop;
  v_existing:=jsonb_build_object('analysisId',p_analysis_id,'items',v_results,'duplicate',false,'atomic',true);
  insert into public.ai_capa_batch_events(org_id,user_id,batch_client_mutation_id,analysis_id,result) values(v_org,v_user,p_batch_client_mutation_id,p_analysis_id,v_existing);
  return v_existing;
end$$;

revoke all on function public.create_ai_capa_batch(uuid,uuid,uuid,jsonb) from public,anon;
grant execute on function public.create_ai_capa_batch(uuid,uuid,uuid,jsonb) to authenticated;
grant select on public.ai_capa_analyses,public.ai_capa_sources,public.ai_capa_batch_events to authenticated;

commit;
