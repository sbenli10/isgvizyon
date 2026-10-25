begin;
create or replace function public.get_mobile_field_task(p_task_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_org uuid:=public.get_active_workspace_id();v_task public.osgb_tasks%rowtype;v_company text;v_creator text;
begin
  select * into v_task from public.osgb_tasks t where t.id=p_task_id and t.organization_id=v_org and (t.assigned_profile_id=auth.uid() or t.created_by=auth.uid() or public.mobile_osgb_manager(v_org));
  if not found or not public.is_active_workspace_member(v_org) or not public.mobile_osgb_feature_allowed(v_org) then raise exception 'Task not accessible';end if;
  select company_name into v_company from public.isgkatip_companies where id=v_task.company_id and org_id=v_org;select full_name into v_creator from public.profiles where id=v_task.created_by;
  return to_jsonb(v_task)||jsonb_build_object('company_name',v_company,'creator_name',v_creator,'can_update',v_task.assigned_profile_id=auth.uid() or v_task.created_by=auth.uid() or public.mobile_osgb_manager(v_org));
end $$;
revoke all on function public.get_mobile_field_task(uuid) from public,anon;
grant execute on function public.get_mobile_field_task(uuid) to authenticated;
commit;
