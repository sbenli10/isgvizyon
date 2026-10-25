begin;

drop policy if exists "Mobile assigned visit scope" on public.osgb_field_visits;
create policy "Mobile assigned visit scope" on public.osgb_field_visits as restrictive for select to authenticated using(
  public.mobile_osgb_manager(organization_id) or created_by=auth.uid() or coordinator_profile_id=auth.uid() or exists(select 1 from public.osgb_visit_personnel vp where vp.visit_id=id and vp.profile_id=auth.uid())
);
drop policy if exists "Mobile visit write scope" on public.osgb_field_visits;
create policy "Mobile visit write scope" on public.osgb_field_visits as restrictive for all to authenticated using(
  public.mobile_osgb_manager(organization_id) or coordinator_profile_id=auth.uid() or exists(select 1 from public.osgb_visit_personnel vp where vp.visit_id=id and vp.profile_id=auth.uid())
) with check(public.mobile_osgb_manager(organization_id) or coordinator_profile_id=auth.uid() or exists(select 1 from public.osgb_visit_personnel vp where vp.visit_id=id and vp.profile_id=auth.uid()));

drop policy if exists "Mobile assigned task scope" on public.osgb_tasks;
create policy "Mobile assigned task scope" on public.osgb_tasks as restrictive for select to authenticated using(
  public.mobile_osgb_manager(organization_id) or created_by=auth.uid() or assigned_profile_id=auth.uid()
);
drop policy if exists "Mobile task write scope" on public.osgb_tasks;
create policy "Mobile task write scope" on public.osgb_tasks as restrictive for update to authenticated using(
  public.mobile_osgb_manager(organization_id) or created_by=auth.uid() or assigned_profile_id=auth.uid()
) with check(public.mobile_osgb_manager(organization_id) or created_by=auth.uid() or assigned_profile_id=auth.uid());

drop policy if exists "Mobile visit evidence scope" on public.osgb_visit_evidence;
create policy "Mobile visit evidence scope" on public.osgb_visit_evidence as restrictive for select to authenticated using(
  exists(select 1 from public.osgb_field_visits v where v.id=visit_id and v.organization_id=organization_id and (public.mobile_osgb_manager(v.organization_id) or v.created_by=auth.uid() or public.mobile_visit_assigned(v.id,auth.uid())))
);
drop policy if exists "Mobile visit evidence write scope" on public.osgb_visit_evidence;
create policy "Mobile visit evidence write scope" on public.osgb_visit_evidence as restrictive for all to authenticated using(
  exists(select 1 from public.osgb_field_visits v where v.id=visit_id and v.organization_id=organization_id and v.visit_status='in_progress' and (public.mobile_osgb_manager(v.organization_id) or public.mobile_visit_assigned(v.id,auth.uid())))
) with check(exists(select 1 from public.osgb_field_visits v where v.id=visit_id and v.organization_id=organization_id and v.visit_status='in_progress' and (public.mobile_osgb_manager(v.organization_id) or public.mobile_visit_assigned(v.id,auth.uid()))));

create or replace function public.guard_osgb_visit_lifecycle()
returns trigger language plpgsql set search_path=public as $$
declare v_user uuid:=auth.uid();v_manager boolean;v_assigned boolean;
begin
  v_manager:=public.mobile_osgb_manager(coalesce(new.organization_id,old.organization_id));
  if tg_op='INSERT' then
    if not v_manager then raise exception 'Operation permission required';end if;
    if new.visit_status<>'planned' or new.planned_start_at<=now() then raise exception 'New visit must be planned in the future';end if;
    if not exists(select 1 from public.isgkatip_companies c where c.id=new.company_id and c.org_id=new.organization_id and c.is_deleted=false and c.is_osgb_managed=true) then raise exception 'Company is not accessible';end if;
    new.created_by:=v_user;new.updated_at:=now();return new;
  end if;
  v_assigned:=new.coordinator_profile_id=v_user or exists(select 1 from public.osgb_visit_personnel vp where vp.visit_id=old.id and vp.profile_id=v_user);
  if old.visit_status='completed' then raise exception 'Completed visit is immutable';end if;
  if new.visit_status is distinct from old.visit_status then
    if old.visit_status='planned' and new.visit_status='in_progress' and (v_assigned or v_manager) then
      if exists(select 1 from public.osgb_field_visits v where v.organization_id=old.organization_id and v.id<>old.id and v.visit_status='in_progress' and (v.coordinator_profile_id=v_user or public.mobile_visit_assigned(v.id,v_user))) then raise exception 'Another active visit exists';end if;
      new.actual_start_at:=now();
    elsif old.visit_status='in_progress' and new.visit_status='completed' and (v_assigned or v_manager) then
      if nullif(btrim(coalesce(new.service_summary,'')),'') is null or nullif(btrim(coalesce(new.completion_actions,'')),'') is null then raise exception 'Visit summary and actions are required';end if;new.actual_end_at:=now();
    elsif old.visit_status='planned' and new.visit_status='cancelled' and v_manager then null;
    else raise exception 'Invalid visit state transition';end if;
  end if;
  new.version:=old.version+1;new.updated_at:=now();return new;
end $$;
drop trigger if exists trg_guard_osgb_visit_lifecycle on public.osgb_field_visits;
create trigger trg_guard_osgb_visit_lifecycle before insert or update on public.osgb_field_visits for each row execute function public.guard_osgb_visit_lifecycle();

create or replace function public.guard_osgb_task_lifecycle()
returns trigger language plpgsql set search_path=public as $$
begin
  if old.status='completed' and new is distinct from old then raise exception 'Completed task is immutable';end if;
  if new.status is distinct from old.status and not((old.status='open' and new.status in('in_progress','completed','cancelled')) or (old.status='in_progress' and new.status in('completed','cancelled'))) then raise exception 'Invalid task state transition';end if;
  new.version:=old.version+1;new.updated_at:=now();return new;
end $$;
drop trigger if exists trg_guard_osgb_task_lifecycle on public.osgb_tasks;
create trigger trg_guard_osgb_task_lifecycle before update on public.osgb_tasks for each row execute function public.guard_osgb_task_lifecycle();

revoke all on function public.guard_osgb_visit_lifecycle(),public.guard_osgb_task_lifecycle() from public,anon,authenticated;
commit;
