begin;

-- Permit up to four separate, private evidence photos for every mobile CAPA finding.
-- The existing capa_records.media_urls column and capa-evidence bucket are reused;
-- no new attachment table or public URL is introduced.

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
  v_evidence_photo text;
  v_evidence_photos jsonb;
  v_media_urls jsonb;
  v_hash text;
  v_edited boolean;
  v_manual boolean;
begin
  if v_user is null or p_batch_client_mutation_id is null then
    raise exception 'not_authenticated_or_mutation_missing' using errcode='42501';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'invalid_batch_items' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ai-capa-batch:'||p_batch_client_mutation_id::text,0));
  select result into v_existing
  from public.ai_capa_batch_events
  where org_id=v_org and user_id=v_user and batch_client_mutation_id=p_batch_client_mutation_id;
  if found then return v_existing||jsonb_build_object('duplicate',true); end if;

  select * into v_profile from public.profiles where id=v_user and coalesce(is_active,true);
  if not found or v_org is null or not public.is_active_workspace_member(v_org) then
    raise exception 'active_membership_required' using errcode='42501';
  end if;
  if not exists(
    select 1 from public.companies c
    where c.id=p_company_id and c.organization_id=v_org and coalesce(c.is_active,true)
  ) then
    raise exception 'company_not_accessible' using errcode='42501';
  end if;

  if p_analysis_id is not null then
    select * into v_analysis
    from public.ai_capa_analyses
    where id=p_analysis_id and org_id=v_org and user_id=v_user and company_id=p_company_id
    for update;
    if not found or v_analysis.expires_at<=now() then
      raise exception 'analysis_not_accessible_or_expired' using errcode='42501';
    end if;
  elsif exists(select 1 from jsonb_array_elements(p_items) i where not coalesce((i->>'manual')::boolean,false)) then
    raise exception 'analysis_required_for_ai_suggestion' using errcode='22023';
  end if;

  select * into v_access from public.check_feature_access_for_org(v_org,'capa.count') limit 1;
  if not coalesce(v_access.allowed,false) then
    raise exception 'capa_feature_denied:%',coalesce(v_access.reason,'not_allowed');
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_original:=null;v_photo:=null;v_evidence_photo:=null;v_hash:=null;
    v_evidence_photos:='[]'::jsonb;v_media_urls:='[]'::jsonb;
    begin
      v_suggestion:=(v_item->>'suggestionId')::uuid;
      v_item_mutation:=(v_item->>'clientMutationId')::uuid;
      v_deadline:=(v_item->>'deadline')::date;
      v_manual:=coalesce((v_item->>'manual')::boolean,false);
    exception when others then
      raise exception 'invalid_item_identifier_or_deadline' using errcode='22023';
    end;

    if not v_manual then
      select value into v_original
      from jsonb_array_elements(v_analysis.suggestions)
      where value->>'suggestionId'=v_suggestion::text limit 1;
      if v_original is null then raise exception 'suggestion_not_in_analysis' using errcode='22023'; end if;
      if exists(
        select 1 from public.ai_capa_sources s
        where s.org_id=v_org and s.analysis_id=p_analysis_id and s.suggestion_id=v_suggestion
      ) then raise exception 'suggestion_already_tracked' using errcode='23505'; end if;
      v_photo:=v_original->>'sourcePhotoPath';
    else
      v_photo:=nullif(v_item->>'sourcePhotoPath','');
    end if;
    v_evidence_photos:=coalesce(v_item->'evidencePhotoPaths','[]'::jsonb);
    if jsonb_typeof(v_evidence_photos)<>'array' or jsonb_array_length(v_evidence_photos)>4 then
      raise exception 'evidence_photo_count_invalid' using errcode='22023';
    end if;

    v_finding:=btrim(coalesce(v_item->>'findingDescription',''));
    v_risk:=btrim(coalesce(v_item->>'riskDescription',''));
    v_action:=btrim(coalesce(v_item->>'correctiveAction',''));
    v_priority:=v_item->>'priority';
    if length(v_finding) not between 3 and 2000
      or length(v_risk) not between 3 and 2000
      or length(v_action) not between 3 and 4000 then
      raise exception 'required_capa_text_invalid' using errcode='22023';
    end if;
    if v_priority not in('Kritik','Yüksek','Orta','Düşük')
      or v_deadline<timezone('Europe/Istanbul',now())::date then
      raise exception 'priority_or_deadline_invalid' using errcode='22023';
    end if;

    select p.* into v_assignee
    from public.profiles p
    join public.organization_members om on om.user_id=p.id and om.organization_id=v_org and om.status='active'
    where p.id=(v_item->>'assignedUserId')::uuid and coalesce(p.is_active,true);
    if not found then raise exception 'assignee_not_active_member' using errcode='42501'; end if;

    if not v_manual and v_photo is null then
      raise exception 'source_photo_invalid' using errcode='22023';
    end if;
    if v_photo is not null then
      if v_manual then
        if not exists(
          select 1 from storage.objects o
          where o.bucket_id='capa-evidence' and o.name=v_photo
            and split_part(o.name,'/',1)=v_org::text
            and split_part(o.name,'/',2)=v_user::text
            and split_part(o.name,'/',3)='manual-capa'
            and split_part(o.name,'/',4)=p_batch_client_mutation_id::text
            and lower(coalesce(o.metadata->>'mimetype','')) in('image/jpeg','image/png','image/webp')
            and coalesce((o.metadata->>'size')::bigint,0) between 1 and 5242880
        ) then raise exception 'source_photo_invalid' using errcode='22023'; end if;
      elsif p_analysis_id is null
        or not(v_photo=any(v_analysis.photo_paths))
        or not exists(
          select 1 from storage.objects o
          where o.bucket_id='capa-evidence' and o.name=v_photo
            and split_part(o.name,'/',1)=v_org::text
            and split_part(o.name,'/',2)=v_user::text
            and split_part(o.name,'/',3)='ai-capa'
            and split_part(o.name,'/',4)=p_analysis_id::text
            and lower(coalesce(o.metadata->>'mimetype','')) in('image/jpeg','image/png','image/webp')
            and coalesce((o.metadata->>'size')::bigint,0) between 1 and 5242880
        ) then raise exception 'source_photo_invalid' using errcode='22023'; end if;
      end if;
    end if;
    for v_evidence_photo in select value from jsonb_array_elements_text(v_evidence_photos) loop
      if nullif(v_evidence_photo,'') is null or not exists(
        select 1 from storage.objects o
        where o.bucket_id='capa-evidence' and o.name=v_evidence_photo
          and split_part(o.name,'/',1)=v_org::text
          and split_part(o.name,'/',2)=v_user::text
          and split_part(o.name,'/',3)='manual-capa'
          and split_part(o.name,'/',4)=p_batch_client_mutation_id::text
          and lower(coalesce(o.metadata->>'mimetype','')) in('image/jpeg','image/png','image/webp')
          and coalesce((o.metadata->>'size')::bigint,0) between 1 and 5242880
      ) then raise exception 'evidence_photo_invalid' using errcode='22023'; end if;
    end loop;

    if v_photo is not null then
      v_media_urls:=v_media_urls||jsonb_build_array('storage://capa-evidence/'||v_photo);
    end if;
    for v_evidence_photo in select value from jsonb_array_elements_text(v_evidence_photos) loop
      if not v_media_urls @> jsonb_build_array('storage://capa-evidence/'||v_evidence_photo) then
        v_media_urls:=v_media_urls||jsonb_build_array('storage://capa-evidence/'||v_evidence_photo);
      end if;
    end loop;

    if v_manual then
      v_edited:=true;
    else
      v_hash:=encode(digest(convert_to((v_original-'originalHash')::text,'UTF8'),'sha256'),'hex');
      v_edited:=v_finding is distinct from v_original->>'findingDescription'
        or v_risk is distinct from v_original->>'riskDescription'
        or v_action is distinct from v_original->>'correctiveAction'
        or v_priority is distinct from v_original->>'suggestedPriority';
    end if;

    insert into public.capa_records(
      org_id,user_id,company_id,non_conformity,root_cause,corrective_action,
      assigned_person,assigned_user_id,deadline,status,priority,notes,media_urls,client_mutation_id
    ) values(
      v_org,v_user,p_company_id,v_finding,v_risk,v_action,
      coalesce(nullif(v_assignee.full_name,''),v_assignee.email),v_assignee.id,v_deadline,'Açık',v_priority,
      case when v_manual then 'Mobil kullanıcı tarafından oluşturuldu.' else 'AI fotoğraf analizi önerisi kullanıcı tarafından incelenip onaylandı.' end,
      v_media_urls,
      v_item_mutation
    ) returning * into v_capa;

    if not v_manual then
      insert into public.ai_capa_sources(
        org_id,analysis_id,suggestion_id,capa_record_id,source_photo_path,model_version,
        original_suggestion_hash,user_edited,final_snapshot,approved_by
      ) values(
        v_org,p_analysis_id,v_suggestion,v_capa.id,v_photo,v_analysis.model_version,
        v_hash,v_edited,jsonb_build_object(
          'findingDescription',v_finding,'riskDescription',v_risk,'correctiveAction',v_action,
          'priority',v_priority,'assignedUserId',v_assignee.id,'deadline',v_deadline
        ),v_user
      );
    end if;

    insert into public.capa_activity_logs(org_id,user_id,company_id,capa_record_id,action_type,title,description,metadata)
    values(
      v_org,v_user,p_company_id,v_capa.id,'created',
      case when v_manual then 'Mobil manuel DÖF oluşturuldu' else 'AI önerisinden DÖF oluşturuldu' end,
      v_finding,
      jsonb_strip_nulls(jsonb_build_object(
        'source',case when v_manual then 'mobile_manual' else 'ai_photo_analysis' end,
        'analysisId',p_analysis_id,'suggestionId',v_suggestion,
        'modelVersion',case when v_manual then null else v_analysis.model_version end,
        'userEdited',v_edited,'originalSuggestionHash',v_hash
      ))
    );
    insert into public.notifications(
      user_id,type,category,title,message,priority,related_id,related_table,action_label,action_url,metadata
    ) values(
      v_assignee.id,'assignment','capa','Yeni DÖF görevi',left(v_finding,240),
      case when v_priority='Kritik'then'high'else'normal'end,
      v_capa.id,'capa_records','DÖF ayrıntısını aç','/capa',
      jsonb_build_object('capaId',v_capa.id,'organizationId',v_org,'source',case when v_manual then 'mobile_manual' else 'ai_photo_analysis' end)
    );
    v_results:=v_results||jsonb_build_array(jsonb_build_object(
      'suggestionId',v_suggestion,'capaId',v_capa.id,
      'capaNumber','DÖF-'||upper(left(replace(v_capa.id::text,'-',''),8))
    ));
  end loop;

  v_existing:=jsonb_build_object('analysisId',p_analysis_id,'items',v_results,'duplicate',false,'atomic',true);
  insert into public.ai_capa_batch_events(org_id,user_id,batch_client_mutation_id,analysis_id,result)
  values(v_org,v_user,p_batch_client_mutation_id,p_analysis_id,v_existing);
  return v_existing;
end$$;

revoke all on function public.create_ai_capa_batch(uuid,uuid,uuid,jsonb) from public,anon;
grant execute on function public.create_ai_capa_batch(uuid,uuid,uuid,jsonb) to authenticated;

commit;
