begin;
create unique index if not exists idx_osgb_tasks_one_visit_follow_up on public.osgb_tasks(related_visit_id,source) where related_visit_id is not null and source='mobile_visit_follow_up' and status not in('completed','cancelled');
create or replace function public.create_mobile_visit_follow_up_task() returns trigger language plpgsql security definer set search_path=public as $$
declare v_assignee uuid;v_name text;v_task uuid;
begin
  if new.visit_status='completed' and old.visit_status is distinct from new.visit_status and new.follow_up_at is not null then
    v_assignee:=coalesce(new.coordinator_profile_id,new.created_by);select full_name into v_name from public.profiles where id=v_assignee;
    insert into public.osgb_tasks(user_id,organization_id,company_id,related_visit_id,title,description,priority,status,assigned_profile_id,assigned_to,due_date,source,created_by)
    values(coalesce(new.created_by,v_assignee),new.organization_id,new.company_id,new.id,'Ziyaret takip işlemi',new.next_action_summary,'medium','open',v_assignee,v_name,(timezone('Europe/Istanbul',new.follow_up_at))::date,'mobile_visit_follow_up',coalesce(new.created_by,auth.uid()))
    on conflict(related_visit_id,source) where related_visit_id is not null and source='mobile_visit_follow_up' and status not in('completed','cancelled') do nothing returning id into v_task;
    if v_task is not null then perform public.mobile_field_notify(new.organization_id,new.id,v_task,v_assignee,'follow-up-created:'||v_task,'Ziyaret takip görevi oluşturuldu',coalesce(new.next_action_summary,'Ziyaret sonrası takip görevi oluşturuldu.'),'normal');end if;
  end if;return new;
end $$;
drop trigger if exists trg_create_mobile_visit_follow_up_task on public.osgb_field_visits;
create trigger trg_create_mobile_visit_follow_up_task after update of visit_status,follow_up_at on public.osgb_field_visits for each row execute function public.create_mobile_visit_follow_up_task();
revoke all on function public.create_mobile_visit_follow_up_task() from public,anon,authenticated;
commit;
