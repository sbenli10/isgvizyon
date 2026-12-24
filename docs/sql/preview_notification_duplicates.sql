select category,count(*) as candidates,count(distinct keeper_id) as keepers from (-- One shared definition for preview, backup and execution. Only historical,
-- verified overdue reminders are eligible. Keep one per read state.
with verified as (
  select n.id, n.created_at, n.user_id, n.related_id, n.related_table, n.category,
         n.title, n.type, n.priority, n.action_url, n.action_label, n.is_read,
         n.metadata - 'days_left' - 'days_overdue' as details,
         regexp_replace(n.message, ' [0-9]+ gün önce geçti$', '') as subject
  from public.notifications n
  left join public.risk_items r on n.related_table = 'risk_items' and r.id = n.related_id
  left join public.risk_assessments a on a.id = r.assessment_id
  left join public.findings f on n.related_table = 'findings' and f.id = n.related_id
  left join public.inspections i on i.id = f.inspection_id
  where n.type = 'error' and n.expires_at is null and n.is_read is not null
    and n.created_at < now() and n.created_at is not null
    and n.message ~ ' [0-9]+ gün önce geçti$'
    and not exists (select 1 from public.osgb_field_notification_events e where e.notification_id = n.id)
    and not exists (select 1 from public.capa_notification_events e where e.notification_id = n.id)
    and not exists (select 1 from public.incident_notification_events e where e.notification_id = n.id)
    and not (n.metadata ?| array['eventKey','dedupeKey','organizationId','organization_id'])
    and (
      (n.category = 'risk' and n.related_table = 'risk_items' and n.user_id = a.user_id
       and n.metadata->>'company_id' = a.company_id::text
       and n.title = '🚨 Risk Termin Geçti!' and n.priority = 'critical'
       and n.action_url = '/risk-assessments/' || r.id and n.action_label = 'Riski Düzenle'
       and n.metadata->>'deadline' = r.deadline::text and r.deadline < (n.created_at at time zone 'UTC')::date
       and n.metadata->>'days_left' = (r.deadline - (n.created_at at time zone 'UTC')::date)::text
       and n.message = format('%s firmasında "%s" riski için termin %s gün önce geçti',
           n.metadata->>'company_name', r.hazard || ' - ' || r.risk, (n.created_at at time zone 'UTC')::date - r.deadline))
      or
      (n.category = 'finding' and n.related_table = 'findings' and n.user_id = i.user_id
       and (f.user_id is null or f.user_id = i.user_id)
       and n.title = '🔍 Saha Bulgusu Çözülmedi' and n.action_url = '/findings/' || f.id
       and n.action_label = 'Bulguyu İncele' and n.metadata->>'due_date' = f.due_date::text
       and n.metadata->>'days_overdue' = ((n.created_at at time zone 'UTC')::date - f.due_date)::text
       and n.message = format('"%s" lokasyonunda "%s" bulgusu için termin %s gün önce geçti',
           n.metadata->>'location_name', left(f.description,60), (n.created_at at time zone 'UTC')::date - f.due_date))
    )
), ranked as (
  select id, category, created_at,
    first_value(id) over w as keeper_id
  from verified
  window w as (partition by user_id, related_table, related_id, category, type, title,
                priority, action_label, action_url, is_read, details, subject
               order by created_at desc, id desc)
)
select id, keeper_id, category, created_at from ranked where id <> keeper_id) q group by 1;
