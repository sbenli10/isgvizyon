-- Faz 2.1: Profiles hassas yetki alanları ve iç workspace RPC koruması.
-- Bağımlılıklar:
--   - 20260430193000_restore_isgbot_function_exec_and_profiles_access.sql
--   - 20260509141000_plan_type_and_feature_limit_policy.sql
--   - 20260509150000_workspace_membership_architecture.sql
--   - 20260731102000_add_platform_admin_access.sql
--
-- Amaç:
--   1) Doğrudan istemci (authenticated/anon) INSERT/UPDATE işlemleriyle
--      is_platform_admin, role, organization_id, active_workspace_id,
--      plan_type, subscription_*, trial_ends_at ve is_active alanlarının
--      değiştirilmesini veya yetki yükseltmeyi veritabanı katmanında engellemek.
--   2) SECURITY DEFINER olan set_profile_workspace iç yardımcı fonksiyonunun
--      PUBLIC/anon/authenticated tarafından doğrudan RPC ile çağrılmasını kapatmak.
--   3) Meşru backend (service_role), auth trigger (handle_new_user) ve
--      SECURITY DEFINER RPC akışlarını (postgres/supabase_admin) korumak.

-- 1) İç yardımcı SECURITY DEFINER RPC için en az yetki (least privilege)
do $$
begin
  if to_regprocedure('public.set_profile_workspace(uuid, uuid, text)') is not null then
    revoke all on function public.set_profile_workspace(uuid, uuid, text) from public;
    revoke all on function public.set_profile_workspace(uuid, uuid, text) from anon;
    revoke all on function public.set_profile_workspace(uuid, uuid, text) from authenticated;
    grant execute on function public.set_profile_workspace(uuid, uuid, text) to service_role;
  end if;
end
$$;

-- 2) Sürüm kontrollü protect_profile_sensitive_fields trigger fonksiyonu
--    Not: Mevcut migration'lar (set_profile_workspace, bootstrap_platform_admin,
--    plan_type_and_feature_limit_policy) p.proname = 'protect_profile_sensitive_fields'
--    adını aradığı için fonksiyon adı bilinçli olarak korunmuştur.
create or replace function public.protect_profile_sensitive_fields()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_normalized_role text;
begin
  -- Yalnızca doğrudan istemci rolleri (authenticated / anon) kısıtlanır.
  -- postgres / supabase_admin / supabase_auth_admin / service_role ve
  -- postgres sahipli SECURITY DEFINER RPC'ler (create_workspace_organization,
  -- handle_new_user, bootstrap_platform_admin, ödeme/abonelik RPC'leri) etkilenmez.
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

revoke all on function public.protect_profile_sensitive_fields() from public;
revoke all on function public.protect_profile_sensitive_fields() from anon;
revoke all on function public.protect_profile_sensitive_fields() from authenticated;

-- Varsa eski/yinelenen protect_profile_sensitive_fields trigger'larını temizleyip tekil trigger kur
do $$
declare
  v_trigger record;
begin
  for v_trigger in
    select t.tgname
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    where t.tgrelid = 'public.profiles'::regclass
      and p.proname = 'protect_profile_sensitive_fields'
      and not t.tgisinternal
  loop
    execute format('drop trigger if exists %I on public.profiles', v_trigger.tgname);
  end loop;
end
$$;

create trigger trg_protect_profile_sensitive_fields
before insert or update on public.profiles
for each row
execute function public.protect_profile_sensitive_fields();

-- 3) RLS politikalarının minimum yetki ile açık kaldığını teyit et
alter table public.profiles enable row level security;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);
