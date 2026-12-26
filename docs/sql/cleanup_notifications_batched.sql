-- DO NOT run on the live database without a verified backup and tested rollout.
-- Same dedicated PostgreSQL connection throughout. No transaction pooler.
-- Start after generator deployment. Stop if the counts differ from the approved preview.
begin isolation level repeatable read;
set local time zone 'UTC';
create temp table reminder_candidates on commit preserve rows as
-- One shared definition for preview, backup and execution. Only historical,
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
select id, keeper_id, category, created_at from ranked where id <> keeper_id;
alter table reminder_candidates add primary key (id);
-- Track changes to both copies. No long-running lock on the production table.
alter table reminder_candidates add column candidate_version xid, add column keeper_version xid;
update reminder_candidates q set candidate_version = n.xmin, keeper_version = k.xmin
from public.notifications n, public.notifications k
where n.id = q.id and k.id = q.keeper_id;
create index on reminder_candidates (created_at, id);
select category, count(*) as candidates, count(distinct keeper_id) as keepers
from reminder_candidates group by category;
commit;

-- Repeat only this block. Each iteration commits individually.
-- A changed/deleted row or unavailable lock skips the candidate, never the keeper.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '30s';
with batch as materialized (
  select * from reminder_candidates order by created_at, id limit 500
), verified as materialized (
  select n.id from batch b
  join public.notifications n on n.id = b.id and n.xmin = b.candidate_version
  join public.notifications k on k.id = b.keeper_id and k.xmin = b.keeper_version
  where not exists (select 1 from public.osgb_field_notification_events e where e.notification_id = n.id)
    and not exists (select 1 from public.capa_notification_events e where e.notification_id = n.id)
    and not exists (select 1 from public.incident_notification_events e where e.notification_id = n.id)
  order by n.id for update of n, k skip locked
), removed as (
  delete from public.notifications n using verified v where n.id = v.id returning n.id
), processed as (
  delete from reminder_candidates q using batch b where q.id = b.id returning q.id
)
select (select count(*) from processed) as processed, (select count(*) from removed) as deleted;
commit;

-- Stop when processed = 0. Re-preview skipped rows separately.
-- Run vacuum (analyze) public.notifications separately, then measure actual bytes.
-- Do not run VACUUM FULL without a separate maintenance window.
-- 6) Read-only check for the stray duplicate bucket name. Do not delete it
-- from this script. Confirm object count first.
select id, name, public, created_at
from storage.buckets
where id in ('certificate-files', 'certificate-files bucket')
   or name in ('certificate-files', 'certificate-files bucket');

select bucket_id, count(*) as object_count
from storage.objects
where bucket_id in ('certificate-files', 'certificate-files bucket')
group by bucket_id;
