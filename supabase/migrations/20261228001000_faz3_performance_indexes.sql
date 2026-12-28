-- Faz 3.3 — Performance composite & partial indexes (verified against live elmdzekyyoepdrpnfppn schema).
-- NOTE: Prepared locally for controlled post-backup application; NOT applied to live DB automatically.
-- Does NOT modify RLS policies, SECURITY DEFINER functions, or existing data.

create index if not exists idx_profiles_trialing_ends_at
  on public.profiles (trial_ends_at)
  where subscription_status = 'trialing';

create index if not exists idx_org_subscriptions_trialing_ends_at
  on public.organization_subscriptions (trial_ends_at)
  where status = 'trialing';

create index if not exists idx_notifications_user_unread_partial
  on public.notifications (user_id, created_at desc)
  where is_read = false;

create index if not exists idx_company_documents_org_status_valid_until
  on public.company_documents (organization_id, status, valid_until);

create index if not exists idx_company_documents_company_valid_until
  on public.company_documents (company_id, valid_until);

create index if not exists idx_certificate_jobs_active_queue
  on public.certificate_jobs (status, created_at)
  where status in ('queued', 'processing');

create index if not exists idx_risk_assessments_org_company_active
  on public.risk_assessments (org_id, company_id, created_at desc)
  where is_deleted = false;

create index if not exists idx_risk_items_assessment_sort_score
  on public.risk_items (assessment_id, sort_order, score desc);
