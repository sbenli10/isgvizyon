-- Phase 2.2b notification cleanup runbook.
-- DO NOT run on the live database until the owner approves.
-- Apply supabase/migrations/20261224120000_phase22b_live_security_hardening.sql first
-- so new inserts are deduplicated while this cleanup runs.
--
-- This script deletes in batches of 5,000 rows and commits between batches.
-- It does not take a long table lock. Re-run until each step reports 0.
--
-- After the table is small enough, run VACUUM separately. VACUUM cannot run
-- inside a transaction block:
--   vacuum (analyze) public.notifications;

-- 1) Read-only preview. Safe to run first.
select
  count(*) as total_rows,
  count(*) filter (where created_at < now() - interval '90 days') as older_than_90_days,
  count(*) filter (where coalesce(is_read, false) = true and created_at < now() - interval '30 days') as read_older_than_30_days,
  count(*) filter (where expires_at is not null and expires_at < now()) as expired_rows
from public.notifications;

-- 2) Duplicate preview by the same key the insert trigger uses.
select
  user_id,
  coalesce(metadata ->> 'eventKey', metadata ->> 'dedupeKey', type || ':' || coalesce(related_id::text, '') || ':' || title) as dedupe_key,
  count(*) as copies
from public.notifications
group by 1, 2
having count(*) > 1
order by copies desc
limit 50;

-- 3) Delete expired / old rows in batches of 5,000.
-- Run this DO block repeatedly until it reports deleted = 0.
do $$
declare
  v_deleted integer;
begin
  with doomed as (
    select id
    from public.notifications
    where created_at < now() - interval '90 days'
       or (coalesce(is_read, false) = true and created_at < now() - interval '30 days')
       or (expires_at is not null and expires_at < now())
    order by created_at
    limit 5000
  )
  delete from public.notifications n
  using doomed
  where n.id = doomed.id;

  get diagnostics v_deleted = row_count;
  raise notice 'retention batch deleted %', v_deleted;
end $$;

-- 4) Delete duplicate copies, keeping the newest row in each group.
-- Run repeatedly until deleted = 0. Batch size 5,000.
do $$
declare
  v_deleted integer;
begin
  with ranked as (
    select
      id,
      row_number() over (
        partition by
          user_id,
          coalesce(
            metadata ->> 'eventKey',
            metadata ->> 'dedupeKey',
            concat_ws(':', type, category, related_table, related_id::text, title, to_char(timezone('Europe/Istanbul', created_at), 'YYYY-MM-DD'))
          )
        order by created_at desc, id desc
      ) as rn
    from public.notifications
  ),
  doomed as (
    select id
    from ranked
    where rn > 1
    limit 5000
  )
  delete from public.notifications n
  using doomed
  where n.id = doomed.id;

  get diagnostics v_deleted = row_count;
  raise notice 'duplicate batch deleted %', v_deleted;
end $$;

-- 5) After duplicates are gone, the owner may add a uniqueness guard:
-- create unique index concurrently if not exists idx_notifications_user_dedupe_unique
--   on public.notifications (user_id, (metadata ->> 'dedupeKey'))
--   where metadata ? 'dedupeKey';
-- CREATE INDEX CONCURRENTLY cannot run inside a transaction.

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
