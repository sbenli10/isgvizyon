-- Faz 2.4: safety_documents bucket'ının Faz 2.1 dışında kalan prefix'leri
-- (firma-arsivi/* ve library/*) için organizasyon/kullanıcı bazlı Storage RLS
-- izolasyonu ve bucket boyutu sınırları.
--
-- Bağımlılıklar:
--   - 20260509150000_workspace_membership_architecture.sql
--   - 20260604100000_add_osgb_archive_files.sql
--   - 20261002120000_secure_mobile_company_employee_reads.sql
--   - 20261227002000_harden_osgb_archive_and_portal_storage_rls.sql
--
-- Not: Faz 2.1 kapsamında kurulan osgb-archive/* ve osgb-client-portal
-- politikalarına dokunulmaz ve mevcut hiçbir dosya silinmez veya taşınmaz.

-- 1) Bucket gizlilik ve boyut sınırları (mevcut dosyaları etkilemez)
update storage.buckets
set
  public = false,
  file_size_limit = coalesce(least(file_size_limit, 20971520), 20971520)
where id = 'safety_documents';

update storage.buckets
set
  public = false,
  file_size_limit = coalesce(least(file_size_limit, 10485760), 10485760)
where id = 'osgb-client-portal';

-- 2) firma-arsivi/<company_uuid>/<folder>/<dosya> erişim doğrulayıcı
create or replace function public.can_access_company_archive_object(
  p_object_name text,
  p_action text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_segments text[];
  v_company_id uuid;
  v_action text := lower(trim(coalesce(p_action, '')));
  v_company record;
  v_isgkatip_org_id uuid;
begin
  if v_uid is null then
    return false;
  end if;

  if not public.is_safe_storage_object_path(p_object_name) then
    return false;
  end if;

  v_segments := string_to_array(p_object_name, '/');
  -- Beklenen format: firma-arsivi/<company_uuid>/<analizler|belgeler|fotograflar|bilgiler>/<dosya_adi>
  if coalesce(array_length(v_segments, 1), 0) < 4 then
    return false;
  end if;

  if v_segments[1] <> 'firma-arsivi' then
    return false;
  end if;

  if v_segments[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  if lower(v_segments[3]) not in ('analizler', 'belgeler', 'fotograflar', 'bilgiler') then
    return false;
  end if;

  v_company_id := v_segments[2]::uuid;

  -- Önce public.companies kaydını kontrol et
  select c.organization_id, c.user_id, coalesce(c.is_active, true) as is_active
  into v_company
  from public.companies c
  where c.id = v_company_id
  limit 1;

  if found then
    if not v_company.is_active then
      return false;
    end if;

    if v_company.organization_id is not null then
      if not public.is_active_workspace_member(v_company.organization_id) then
        return false;
      end if;

      if v_action in ('read', 'upload') then
        return true;
      end if;

      if v_action in ('update', 'delete') then
        return v_company.user_id = v_uid
          or public.is_organization_admin(v_company.organization_id)
          or exists (
            select 1
            from public.organization_members om
            where om.organization_id = v_company.organization_id
              and om.user_id = v_uid
              and om.status = 'active'
              and lower(coalesce(om.role, '')) in ('owner', 'admin', 'operations_manager', 'inspector', 'staff')
          );
      end if;

      return false;
    end if;

    -- Kişisel (organizasyonsuz) firma kaydı: yalnızca sahibi erişebilir
    return v_company.user_id = v_uid
      and v_action in ('read', 'upload', 'update', 'delete');
  end if;

  -- AssignmentLetters vb. akışlarda companyId isgkatip_companies tablosundan gelebilir
  select ic.org_id
  into v_isgkatip_org_id
  from public.isgkatip_companies ic
  where ic.id = v_company_id
    and coalesce(ic.is_deleted, false) = false
  limit 1;

  if v_isgkatip_org_id is not null then
    if not public.is_active_workspace_member(v_isgkatip_org_id) then
      return false;
    end if;

    if v_action in ('read', 'upload') then
      return true;
    end if;

    if v_action in ('update', 'delete') then
      return public.is_organization_admin(v_isgkatip_org_id)
        or exists (
          select 1
          from public.organization_members om
          where om.organization_id = v_isgkatip_org_id
            and om.user_id = v_uid
            and om.status = 'active'
            and lower(coalesce(om.role, '')) in ('owner', 'admin', 'operations_manager', 'inspector', 'staff')
        );
    end if;
  end if;

  return false;
end;
$$;

-- 3) SafetyLibrary izole doküman alanı:
--    library/org/<org_uuid>/<dosya> veya library/user/<user_uuid>/<dosya>
create or replace function public.can_access_safety_library_object(
  p_object_name text,
  p_action text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_segments text[];
  v_scope_kind text;
  v_scope_id uuid;
  v_action text := lower(trim(coalesce(p_action, '')));
begin
  if v_uid is null then
    return false;
  end if;

  if not public.is_safe_storage_object_path(p_object_name) then
    return false;
  end if;

  v_segments := string_to_array(p_object_name, '/');
  if coalesce(array_length(v_segments, 1), 0) < 4 then
    return false;
  end if;

  if v_segments[1] <> 'library' then
    return false;
  end if;

  v_scope_kind := lower(v_segments[2]);
  if v_scope_kind not in ('org', 'user') then
    return false;
  end if;

  if v_segments[3] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_scope_id := v_segments[3]::uuid;

  if v_scope_kind = 'user' then
    return v_scope_id = v_uid and v_action in ('read', 'upload', 'update', 'delete');
  end if;

  if not public.is_active_workspace_member(v_scope_id) then
    return false;
  end if;

  if v_action in ('read', 'upload') then
    return true;
  end if;

  if v_action in ('update', 'delete') then
    return public.is_organization_admin(v_scope_id)
      or exists (
        select 1
        from public.organization_members om
        where om.organization_id = v_scope_id
          and om.user_id = v_uid
          and om.status = 'active'
          and lower(coalesce(om.role, '')) in ('owner', 'admin', 'operations_manager', 'secretary', 'inspector', 'staff')
      );
  end if;

  return false;
end;
$$;

revoke all on function public.can_access_company_archive_object(text, text) from public, anon;
grant execute on function public.can_access_company_archive_object(text, text) to authenticated, service_role;

revoke all on function public.can_access_safety_library_object(text, text) from public, anon;
grant execute on function public.can_access_safety_library_object(text, text) to authenticated, service_role;

-- 4) storage.objects: firma-arsivi/* politikaları
drop policy if exists "Company archive scoped read" on storage.objects;
create policy "Company archive scoped read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'safety_documents'
  and public.can_access_company_archive_object(name, 'read')
);

drop policy if exists "Company archive scoped upload" on storage.objects;
create policy "Company archive scoped upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'safety_documents'
  and public.can_access_company_archive_object(name, 'upload')
);

drop policy if exists "Company archive scoped update" on storage.objects;
create policy "Company archive scoped update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'safety_documents'
  and public.can_access_company_archive_object(name, 'update')
)
with check (
  bucket_id = 'safety_documents'
  and public.can_access_company_archive_object(name, 'update')
);

drop policy if exists "Company archive scoped delete" on storage.objects;
create policy "Company archive scoped delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'safety_documents'
  and public.can_access_company_archive_object(name, 'delete')
);

-- 5) storage.objects: SafetyLibrary izole library/* politikaları
drop policy if exists "Safety library scoped read" on storage.objects;
create policy "Safety library scoped read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'safety_documents'
  and public.can_access_safety_library_object(name, 'read')
);

drop policy if exists "Safety library scoped upload" on storage.objects;
create policy "Safety library scoped upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'safety_documents'
  and public.can_access_safety_library_object(name, 'upload')
);

drop policy if exists "Safety library scoped update" on storage.objects;
create policy "Safety library scoped update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'safety_documents'
  and public.can_access_safety_library_object(name, 'update')
)
with check (
  bucket_id = 'safety_documents'
  and public.can_access_safety_library_object(name, 'update')
);

drop policy if exists "Safety library scoped delete" on storage.objects;
create policy "Safety library scoped delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'safety_documents'
  and public.can_access_safety_library_object(name, 'delete')
);
