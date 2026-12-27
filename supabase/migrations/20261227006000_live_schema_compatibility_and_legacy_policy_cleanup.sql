-- Faz 2.7: Canlı Supabase (elmdzekyyoepdrpnfppn) şema uyumluluğu ve
-- eski/mükerrer RLS politikalarının OR-bypass riskini kapatan tamamlayıcı migration.
--
-- Uygulama Sırası / Bağımlılıklar (önceki 5 Faz 2 migration'ından SONRA uygulanır):
--   1. 20261227001000_harden_profiles_and_sensitive_rpcs.sql
--   2. 20261227002000_harden_osgb_archive_and_portal_storage_rls.sql
--   3. 20261227003000_atomic_ai_quota_and_osgb_entitlements.sql
--   4. 20261227004000_ai_quota_reconciliation_and_request_hash.sql
--   5. 20261227005000_harden_safety_documents_storage_rls.sql
--   6. 20261227006000_live_schema_compatibility_and_legacy_policy_cleanup.sql (BU DOSYA)
--
-- Güvenlik ve Veri Koruma Garantileri:
--   - Hiçbir kullanıcı verisi, dosya nesnesi veya portal token'ı silinmez.
--   - Harici webhook tetikleyicisine (isgvizyon_mail_tetikleyici) dokunulmaz.
--   - Eski Edge Function'ların kullandığı check_my_feature_access ve
--     increment_my_feature_usage imzaları korunur.

-- ============================================================================
-- 1) PROFILES: subscription_expires_at koruması + eski OR-bypass politikaları
-- ============================================================================

create or replace function public.protect_profile_sensitive_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_normalized_role text;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_normalized_role := lower(trim(coalesce(new.role, '')));

    if coalesce(new.is_platform_admin, false) = true then
      raise exception 'Platform yöneticisi yetkisi doğrudan profil oluşturma ile atanamaz.'
        using errcode = '42501';
    end if;

    if v_normalized_role <> '' and v_normalized_role not in ('staff', 'viewer') then
      raise exception 'Bu profil rolü doğrudan istemci tarafından atanamaz.'
        using errcode = '42501';
    end if;

    if new.organization_id is not null or new.active_workspace_id is not null then
      raise exception 'Organizasyon veya çalışma alanı bağlantısı doğrudan atanamaz.'
        using errcode = '42501';
    end if;

    if coalesce(new.plan_type::text, 'free') <> 'free'
       or coalesce(lower(trim(new.subscription_plan)), 'free') <> 'free'
       or coalesce(lower(trim(new.subscription_status)), 'free') <> 'free'
       or new.subscription_started_at is not null
       or new.subscription_expires_at is not null
       or new.trial_ends_at is not null then
      raise exception 'Abonelik veya deneme alanları doğrudan istemci tarafından atanamaz.'
        using errcode = '42501';
    end if;

    if coalesce(new.is_active, true) = false then
      raise exception 'Profil aktiflik durumu doğrudan istemci tarafından kapatılamaz.'
        using errcode = '42501';
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then
      raise exception 'Profil kimliği değiştirilemez.'
        using errcode = '42501';
    end if;

    if new.is_platform_admin is distinct from old.is_platform_admin then
      raise exception 'Platform yöneticisi yetkisi doğrudan güncellenemez.'
        using errcode = '42501';
    end if;

    if new.role is distinct from old.role then
      raise exception 'Kullanıcı rolü doğrudan güncellenemez.'
        using errcode = '42501';
    end if;

    if new.organization_id is distinct from old.organization_id
       or new.active_workspace_id is distinct from old.active_workspace_id then
      raise exception 'Organizasyon veya aktif çalışma alanı doğrudan güncellenemez.'
        using errcode = '42501';
    end if;

    if new.plan_type is distinct from old.plan_type
       or new.subscription_plan is distinct from old.subscription_plan
       or new.subscription_status is distinct from old.subscription_status
       or new.subscription_started_at is distinct from old.subscription_started_at
       or new.subscription_expires_at is distinct from old.subscription_expires_at
       or new.trial_ends_at is distinct from old.trial_ends_at then
      raise exception 'Abonelik ve paket alanları doğrudan güncellenemez.'
        using errcode = '42501';
    end if;

    if new.is_active is distinct from old.is_active then
      raise exception 'Hesap aktiflik durumu doğrudan güncellenemez.'
        using errcode = '42501';
    end if;

    return new;
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_sensitive_fields() from public, anon, authenticated;

-- Canlıda tespit edilen eski profiles RLS politikalarını temizle
-- (PostgreSQL permissive politikaları OR ile birleştirir; eski politikalar yeni
--  strict self-only politikasını bypass etmemelidir.)
drop policy if exists "profiles_select_same_org" on public.profiles;
drop policy if exists "profiles_update_self_or_admin" on public.profiles;
drop policy if exists "profiles_insert_self" on public.profiles;

-- ============================================================================
-- 2) DERİNLİKLİ SAVUNMA: current_org_id & has_org_role üyelik doğrulaması
-- ============================================================================

create or replace function public.is_active_workspace_member(_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    join public.organization_members om
      on om.organization_id = _organization_id
     and om.user_id = p.id
     and om.status = 'active'
    where p.id = auth.uid()
      and coalesce(p.is_active, true) = true
      and coalesce(p.active_workspace_id, p.organization_id) = _organization_id
  )
$$;

create or replace function public.is_organization_member(_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_active_workspace_member(_organization_id)
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and coalesce(p.is_platform_admin, false) = true
      and coalesce(p.is_active, true) = true
  )
$$;

-- current_org_id artık yalnızca aktif organization_members üyeliği doğrulanmış org'u döner
create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(p.active_workspace_id, p.organization_id)
  from public.profiles p
  join public.organization_members om
    on om.organization_id = coalesce(p.active_workspace_id, p.organization_id)
   and om.user_id = p.id
   and om.status = 'active'
  where p.id = auth.uid()
    and coalesce(p.is_active, true) = true
  limit 1
$$;

-- has_org_role artık profiles.role yerine aktif organization_members.role (+ user_roles) doğrular
create or replace function public.has_org_role(target_org_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    join public.organization_members om
      on om.organization_id = target_org_id
     and om.user_id = p.id
     and om.status = 'active'
    where p.id = auth.uid()
      and coalesce(p.is_active, true) = true
      and coalesce(p.active_workspace_id, p.organization_id) = target_org_id
      and (
        lower(coalesce(om.role, '')) = any (select lower(value) from unnest(allowed_roles) as value)
        or (
          lower(coalesce(om.role, '')) = 'owner'
          and 'admin' = any (select lower(value) from unnest(allowed_roles) as value)
        )
      )
  )
  or exists (
    select 1
    from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.organization_id = target_org_id
      and lower(coalesce(ur.role, '')) = any (select lower(value) from unnest(allowed_roles) as value)
  )
$$;

revoke all on function public.is_active_workspace_member(uuid) from public, anon;
grant execute on function public.is_active_workspace_member(uuid) to authenticated, service_role;

revoke all on function public.is_organization_member(uuid) from public, anon;
grant execute on function public.is_organization_member(uuid) to authenticated, service_role;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated, service_role;

revoke all on function public.current_org_id() from public, anon;
grant execute on function public.current_org_id() to authenticated, service_role;

revoke all on function public.has_org_role(uuid, text[]) from public, anon;
grant execute on function public.has_org_role(uuid, text[]) to authenticated, service_role;

-- ============================================================================
-- 3) USER_DEMO_SUBSCRIPTIONS: Yetkisiz kendine-demo oluşturma politikasını kaldır
-- ============================================================================

drop policy if exists "Users can insert own demo subscriptions" on public.user_demo_subscriptions;

drop policy if exists "Users can view own demo subscriptions" on public.user_demo_subscriptions;
create policy "Users can view own demo subscriptions"
on public.user_demo_subscriptions
for select
to authenticated
using ((select auth.uid()) = user_id);

revoke insert, update, delete on table public.user_demo_subscriptions from public, anon, authenticated;

-- ============================================================================
-- 4) STORAGE: Canlıdaki eski OR-bypass politikalarını temizle ve boyut sınırı ekle
-- ============================================================================

-- Faz 2.1 (osgb-archive/*) ile çakışan canlı eski politikaları kaldır
drop policy if exists "OSGB archive org scoped read" on storage.objects;
drop policy if exists "OSGB archive org scoped upload" on storage.objects;
drop policy if exists "OSGB archive org scoped update" on storage.objects;
drop policy if exists "OSGB archive org scoped delete" on storage.objects;

-- Faz 2.4 (library/*) ile çakışan canlı eski kök politikalarını kaldır
-- (Canlı doğrulama: safety_documents kökünde 0 adet nesne bulunmaktadır.)
drop policy if exists "Safety library authenticated read root" on storage.objects;
drop policy if exists "Safety library owner insert root" on storage.objects;
drop policy if exists "Safety library owner update root" on storage.objects;
drop policy if exists "Safety library owner delete root" on storage.objects;

-- Canlıda file_size_limit = NULL olan bucket'lara mevcut dosyaları etkilemeden tavan uygula
update storage.buckets
set file_size_limit = coalesce(least(file_size_limit, 20971520), 20971520)
where id in (
  'document-analysis-files',
  'capa-evidence',
  'certificate-files',
  'incident-files',
  'health-surveillance-files',
  'periodic-control-files'
);

update storage.buckets
set file_size_limit = coalesce(least(file_size_limit, 26214400), 26214400)
where id in ('dof-reports', 'reports');

update storage.buckets
set file_size_limit = coalesce(least(file_size_limit, 15728640), 15728640)
where id in ('inspection-photos', 'risk-item-photos', 'dof-images');

update storage.buckets
set file_size_limit = coalesce(least(file_size_limit, 10485760), 10485760)
where id = 'dof-branding';

update storage.buckets
set file_size_limit = coalesce(least(file_size_limit, 5242880), 5242880)
where id in ('risk-assessment-signatures', 'avatars', 'company-logos');
