-- Only scheduled reminders claim an event. No global trigger, retention or
-- index build on the existing notifications table. A failed insert rolls back its claim.
create table if not exists public.scheduled_reminder_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  source_table text not null,
  source_id uuid not null,
  due_on date not null,
  stage text not null,
  primary key (user_id, source_table, source_id, due_on, stage)
);
alter table public.scheduled_reminder_events enable row level security;
revoke all on public.scheduled_reminder_events from public, anon, authenticated;

-- Scheduled work is not tied to the workspace currently selected in the UI.
create or replace function public.reminder_recipient_active(p_user uuid, p_org uuid, p_owner uuid)
returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user and p.is_active is true and (
      (p_org is null and p_owner = p_user)
      or exists (select 1 from public.organization_members m
                 where m.organization_id = p_org and m.user_id = p_user and m.status = 'active')
    )
  );
$$;
revoke all on function public.reminder_recipient_active(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.claim_scheduled_reminder(
  p_user uuid, p_source text, p_id uuid, p_due date, p_stage text
) returns boolean language sql volatile set search_path = public, pg_temp as $$
  with claimed as (
    insert into public.scheduled_reminder_events (user_id, source_table, source_id, due_on, stage)
    values (p_user, p_source, p_id, p_due, p_stage)
    on conflict do nothing returning 1
  )
  select exists (select 1 from claimed);
$$;
revoke all on function public.claim_scheduled_reminder(uuid, text, uuid, date, text) from public, anon, authenticated;

create or replace function public.generate_risk_notifications()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.notifications
    (user_id, type, category, title, message, action_url, action_label, related_id, related_table, priority, metadata)
  select a.user_id, case when r.deadline < current_date then 'error' else 'warning' end, 'risk',
    case when r.deadline < current_date then '🚨 Risk Termin Geçti!' else '⏰ Risk Termin Yaklaşıyor' end,
    format('%s firmasında "%s" riski için termin %s', c.name, r.hazard || ' - ' || r.risk,
      case when r.deadline < current_date then (current_date - r.deadline) || ' gün önce geçti'
           when r.deadline = current_date then 'bugün sona eriyor'
           else (r.deadline - current_date) || ' gün içinde sona erecek' end),
    '/risk-assessments/' || r.id, 'Riski Düzenle', r.id, 'risk_items',
    case when r.deadline < current_date then 'critical' else 'high' end,
    jsonb_build_object('company_id', c.id, 'company_name', c.name, 'deadline', r.deadline,
                       'days_left', r.deadline - current_date, 'organizationId', c.organization_id)
  from public.risk_items r
  join public.risk_assessments a on a.id = r.assessment_id
  join public.companies c on c.id = a.company_id
  where r.status = 'open' and r.deadline <= current_date + 3
    and c.is_active is true and a.is_deleted is not true
    and (a.org_id is null or a.org_id = c.organization_id)
    and case when public.reminder_recipient_active(a.user_id, c.organization_id, c.user_id)
      then public.claim_scheduled_reminder(a.user_id, 'risk_items', r.id, r.deadline,
        case when r.deadline < current_date then 'late' else 'due' end) else false end;
end;
$$;

create or replace function public.generate_finding_notifications()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.notifications
    (user_id, type, category, title, message, action_url, action_label, related_id, related_table, priority, metadata)
  select i.user_id, 'error', 'finding', '🔍 Saha Bulgusu Çözülmedi',
    format('"%s" lokasyonunda "%s" bulgusu için termin %s', i.location_name, left(f.description, 60),
      case when f.due_date = current_date then 'bugün' else (current_date - f.due_date) || ' gün önce geçti' end),
    '/findings/' || f.id, 'Bulguyu İncele', f.id, 'findings',
    case when current_date - f.due_date >= 7 then 'critical'
         when current_date - f.due_date >= 3 then 'high' else 'normal' end,
    jsonb_build_object('location_name', i.location_name, 'due_date', f.due_date,
                       'days_overdue', current_date - f.due_date, 'organizationId', i.org_id)
  from public.findings f
  join public.inspections i on i.id = f.inspection_id
  left join public.companies c on c.id = i.company_id
  where f.is_resolved is false and f.due_date <= current_date
    and (f.user_id is null or f.user_id = i.user_id)
    and (i.company_id is null or (c.is_active is true and c.organization_id is not distinct from i.org_id))
    and case when public.reminder_recipient_active(i.user_id, i.org_id, i.user_id)
      then public.claim_scheduled_reminder(i.user_id, 'findings', f.id, f.due_date,
        case when current_date - f.due_date >= 7 then 'critical'
             when current_date - f.due_date >= 3 then 'high' else 'normal' end) else false end;
end;
$$;

create or replace function public.generate_plan_review_notifications()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.notifications
    (user_id, type, category, title, message, action_url, action_label, related_id, related_table, priority, metadata)
  select p.user_id, 'warning', 'plan', '📋 ADEP Planı Gözden Geçirme Zamanı',
    format('%s firmasında "%s" planının gözden geçirme tarihi %s', p.company_name, p.plan_name,
      case when p.next_review_date < current_date then (current_date - p.next_review_date) || ' gün önce geçti'
           when p.next_review_date = current_date then 'bugün'
           else (p.next_review_date - current_date) || ' gün içinde' end),
    '/adep-plans/' || p.id, 'Planı Gözden Geçir', p.id, 'adep_plans',
    case when p.next_review_date < current_date then 'high'
         when p.next_review_date <= current_date + 3 then 'normal' else 'low' end,
    jsonb_build_object('company_name', p.company_name, 'plan_name', p.plan_name,
                       'next_review_date', p.next_review_date, 'days_left', p.next_review_date - current_date)
  from public.adep_plans p
  left join public.companies c on c.id = p.company_id
  where p.is_deleted is false and p.is_active is true and p.next_review_date <= current_date + 7
    and (p.company_id is null or (c.is_active is true and (p.org_id is null or p.org_id = c.organization_id)))
    and case when public.reminder_recipient_active(p.user_id, coalesce(p.org_id, c.organization_id), coalesce(c.user_id, p.user_id))
      then public.claim_scheduled_reminder(p.user_id, 'adep_plans', p.id, p.next_review_date,
        case when p.next_review_date < current_date then 'late'
             when p.next_review_date <= current_date + 3 then 'soon' else 'due' end) else false end;
end;
$$;

create or replace function public.generate_new_employee_notifications()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.notifications
    (user_id, type, category, title, message, action_url, action_label, related_id, related_table, priority, metadata)
  select c.user_id, 'warning', 'employee', '👤 Yeni Personel İSG Eğitimi Bekleniyor',
    format('%s %s (%s) için İSG eğitimi planlanmalı (%s firması - %s gün önce işe başladı)',
           e.first_name, e.last_name, e.job_title, c.name, current_date - e.start_date),
    '/employees/' || e.id, 'Eğitim Planla', e.id, 'employees',
    case when current_date - e.start_date >= 10 then 'high' else 'normal' end,
    jsonb_build_object('company_id', c.id, 'company_name', c.name, 'job_title', e.job_title,
                       'start_date', e.start_date, 'days_since_hire', current_date - e.start_date)
  from public.employees e join public.companies c on c.id = e.company_id
  where e.start_date between current_date - 15 and current_date
    and c.is_active is true and e.is_active is true
    and case when public.reminder_recipient_active(c.user_id, c.organization_id, c.user_id)
      then public.claim_scheduled_reminder(c.user_id, 'employees', e.id, e.start_date,
        case when current_date - e.start_date >= 10 then 'high' else 'normal' end) else false end;
end;
$$;

create or replace function public.generate_all_notifications()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- Serialize cron runs as well as guarding each individual event.
  perform pg_advisory_xact_lock(2212, 1);
  perform public.generate_risk_notifications();
  perform public.generate_finding_notifications();
  perform public.generate_plan_review_notifications();
  perform public.generate_new_employee_notifications();
  return jsonb_build_object('success', true, 'message', 'All notifications generated', 'timestamp', now());
end;
$$;
revoke all on function public.generate_all_notifications(), public.generate_risk_notifications(),
  public.generate_finding_notifications(), public.generate_plan_review_notifications(),
  public.generate_new_employee_notifications() from public, anon, authenticated;
grant execute on function public.generate_all_notifications() to service_role;
