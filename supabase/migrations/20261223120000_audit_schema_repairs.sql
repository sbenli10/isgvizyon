-- Idempotent schema repairs for production queries that currently 404/400.
-- Safe to re-run in the Supabase SQL editor.

-- 1) Public pricing comparison table used by /landing/pricing
create table if not exists public.platform_plan_comparison_rows (
  id uuid primary key default gen_random_uuid(),
  feature_key text not null,
  feature_label text not null,
  free_value text not null default 'Yok',
  premium_value text not null default 'Yok',
  osgb_value text not null default 'Yok',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_plan_comparison_rows_feature_key_key unique (feature_key)
);

alter table public.platform_plan_comparison_rows enable row level security;

drop policy if exists "Anyone can read active platform plan comparison rows" on public.platform_plan_comparison_rows;
create policy "Anyone can read active platform plan comparison rows"
on public.platform_plan_comparison_rows
for select
to anon, authenticated
using (is_active = true);

drop policy if exists "Platform admins can manage platform plan comparison rows" on public.platform_plan_comparison_rows;
create policy "Platform admins can manage platform plan comparison rows"
on public.platform_plan_comparison_rows
for all
to authenticated
using (public.is_platform_admin())
with check (public.is_platform_admin());

insert into public.platform_plan_comparison_rows (
  feature_key, feature_label, free_value, premium_value, osgb_value, sort_order, is_active
)
values
  ('companies', 'Firma limiti', '1 firma', 'Sınırsız', 'Sınırsız', 10, true),
  ('employees', 'Çalışan limiti', '50 çalışan', 'Sınırsız', 'Sınırsız', 20, true),
  ('inspections', 'Dijital denetim', 'Temel', 'Gelişmiş', 'Gelişmiş', 30, true),
  ('risk', 'Risk değerlendirme', 'Temel', 'AI destekli', 'AI destekli', 40, true),
  ('osgb', 'OSGB operasyon modülü', 'Yok', 'Yok', 'Dahil', 50, true),
  ('certificates', 'Sertifika üretimi', 'Yok', 'Aylık kota', 'Aylık kota', 60, true)
on conflict (feature_key) do nothing;

-- 2) training_question_sets.company_name used by /egitim-sorulari
alter table public.training_question_sets
  add column if not exists company_name text not null default '';

-- 3) isgkatip_companies document profile used by /annual-plans
alter table public.isgkatip_companies
  add column if not exists osgb_document_profile jsonb not null default '{}'::jsonb,
  add column if not exists osgb_document_profile_updated_at timestamptz;

create index if not exists idx_isgkatip_companies_osgb_document_profile
  on public.isgkatip_companies using gin (osgb_document_profile);

notify pgrst, 'reload schema';
