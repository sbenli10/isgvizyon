-- Faz 2.1: OSGB arşiv ve müşteri portalı Storage + tablo RLS izolasyonu.
-- Bağımlılıklar:
--   - 20260416213000_add_osgb_portal_uploads_and_integrations.sql
--   - 20260509150000_workspace_membership_architecture.sql
--   - 20260604100000_add_osgb_archive_files.sql
--   - 20261227001000_harden_profiles_and_sensitive_rpcs.sql
--
-- Amaç:
--   1) safety_documents bucket'ındaki osgb-archive/* nesnelerinde yalnızca
--      prefix kontrolü yapan açık politikaları kaldırıp şirket + organizasyon
--      üyeliği ve işlem bazlı rol doğrulaması uygulamak.
--   2) Path traversal (..), geçersiz UUID ve organizasyon dışı erişimleri
--      hem storage.objects hem public.osgb_archive_files katmanında engellemek.
--   3) osgb-client-portal bucket politikalarında UUID cast hatalarını önlemek,
--      company_id <-> organization_id eşleşmesini ve silme/güncelleme rollerini
--      doğrulamak. (Müşteri portalı yüklemeleri service_role kullanan
--      osgb-client-portal-upload Edge Function üzerinden çalışmaya devam eder.)

create or replace function public.is_safe_storage_object_path(p_object_name text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select
    p_object_name is not null
    and length(trim(p_object_name)) > 0
    and left(p_object_name, 1) <> '/'
    and right(p_object_name, 1) <> '/'
    and position('//' in p_object_name) = 0
    and position('\' in p_object_name) = 0
    and p_object_name !~ '(^|/)\.\.(/|$)'
    and p_object_name !~ '[[:cntrl:]]'
$$;

create or replace function public.can_access_osgb_archive_object(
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
  v_org_id uuid;
  v_action text := lower(trim(coalesce(p_action, '')));
begin
  if v_uid is null then
    return false;
  end if;

  if not public.is_safe_storage_object_path(p_object_name) then
    return false;
  end if;

  v_segments := string_to_array(p_object_name, '/');
  -- Beklenen format: osgb-archive/<company_uuid>/[alt-klasor/...]/<dosya_adi>
  if coalesce(array_length(v_segments, 1), 0) < 3 then
    return false;
  end if;

  if v_segments[1] <> 'osgb-archive' then
    return false;
  end if;

  if v_segments[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_company_id := v_segments[2]::uuid;

  select c.org_id
  into v_org_id
  from public.isgkatip_companies c
  where c.id = v_company_id
    and coalesce(c.is_deleted, false) = false
  limit 1;

  if v_org_id is null then
    return false;
  end if;

  if not public.is_osgb_org_member(v_org_id) then
    return false;
  end if;

  if v_action = 'read' then
    return true;
  end if;

  if v_action = 'upload' then
    return public.is_osgb_org_role(
      v_org_id,
      array['owner', 'admin', 'operations_manager', 'secretary', 'inspector', 'staff']
    );
  end if;

  if v_action in ('update', 'delete') then
    if public.is_osgb_org_role(v_org_id, array['owner', 'admin', 'operations_manager']) then
      return true;
    end if;

    return exists (
      select 1
      from public.osgb_archive_files af
      where af.storage_bucket = 'safety_documents'
        and af.storage_path = p_object_name
        and af.organization_id = v_org_id
        and af.company_id = v_company_id
        and af.user_id = v_uid
    );
  end if;

  return false;
end;
$$;

create or replace function public.can_access_osgb_portal_object(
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
  v_org_id uuid;
  v_company_id uuid;
  v_action text := lower(trim(coalesce(p_action, '')));
begin
  if v_uid is null then
    return false;
  end if;

  if not public.is_safe_storage_object_path(p_object_name) then
    return false;
  end if;

  v_segments := string_to_array(p_object_name, '/');
  -- Beklenen format: <organization_uuid>/<company_uuid>/<dosya_adi>
  if coalesce(array_length(v_segments, 1), 0) < 3 then
    return false;
  end if;

  if v_segments[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or v_segments[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_org_id := v_segments[1]::uuid;
  v_company_id := v_segments[2]::uuid;

  if not public.is_organization_member(v_org_id) then
    return false;
  end if;

  if not exists (
    select 1
    from public.isgkatip_companies c
    where c.id = v_company_id
      and c.org_id = v_org_id
      and coalesce(c.is_deleted, false) = false
  ) then
    return false;
  end if;

  if v_action = 'read' then
    return true;
  end if;

  if v_action in ('update', 'delete') then
    return public.is_osgb_org_role(
      v_org_id,
      array['owner', 'admin', 'operations_manager', 'secretary']
    );
  end if;

  return false;
end;
$$;

revoke all on function public.is_safe_storage_object_path(text) from public;
revoke all on function public.is_safe_storage_object_path(text) from anon;
grant execute on function public.is_safe_storage_object_path(text) to authenticated, service_role;

revoke all on function public.can_access_osgb_archive_object(text, text) from public;
revoke all on function public.can_access_osgb_archive_object(text, text) from anon;
grant execute on function public.can_access_osgb_archive_object(text, text) to authenticated, service_role;

revoke all on function public.can_access_osgb_portal_object(text, text) from public;
revoke all on function public.can_access_osgb_portal_object(text, text) from anon;
grant execute on function public.can_access_osgb_portal_object(text, text) to authenticated, service_role;

-- 1) storage.objects: OSGB arşiv politikalarını tenant ve rol izolasyonuyla yenile
drop policy if exists "OSGB archive authenticated read" on storage.objects;
create policy "OSGB archive authenticated read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'safety_documents'
  and public.can_access_osgb_archive_object(name, 'read')
);

drop policy if exists "OSGB archive authenticated upload" on storage.objects;
create policy "OSGB archive authenticated upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'safety_documents'
  and public.can_access_osgb_archive_object(name, 'upload')
);

drop policy if exists "OSGB archive authenticated update" on storage.objects;
create policy "OSGB archive authenticated update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'safety_documents'
  and public.can_access_osgb_archive_object(name, 'update')
)
with check (
  bucket_id = 'safety_documents'
  and public.can_access_osgb_archive_object(name, 'update')
);

drop policy if exists "OSGB archive authenticated delete" on storage.objects;
create policy "OSGB archive authenticated delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'safety_documents'
  and public.can_access_osgb_archive_object(name, 'delete')
);

-- 2) storage.objects: osgb-client-portal politikalarını güvenli yol/şirket/rol kontrolüyle yenile
drop policy if exists "OSGB client portal files read own organization" on storage.objects;
create policy "OSGB client portal files read own organization"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'osgb-client-portal'
  and public.can_access_osgb_portal_object(name, 'read')
);

drop policy if exists "OSGB client portal files update own organization" on storage.objects;
create policy "OSGB client portal files update own organization"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'osgb-client-portal'
  and public.can_access_osgb_portal_object(name, 'update')
)
with check (
  bucket_id = 'osgb-client-portal'
  and public.can_access_osgb_portal_object(name, 'update')
);

drop policy if exists "OSGB client portal files delete own organization" on storage.objects;
create policy "OSGB client portal files delete own organization"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'osgb-client-portal'
  and public.can_access_osgb_portal_object(name, 'delete')
);

-- 3) public.osgb_archive_files tablo RLS politikalarını sıkılaştır
--    (organization_id null bypass'ını ve şirket/yol uyumsuzluklarını kapat)
alter table public.osgb_archive_files enable row level security;

drop policy if exists "OSGB members can view archive files" on public.osgb_archive_files;
create policy "OSGB members can view archive files"
on public.osgb_archive_files
for select
to authenticated
using (
  organization_id is not null
  and public.is_osgb_org_member(organization_id)
);

drop policy if exists "OSGB members can insert archive files" on public.osgb_archive_files;
create policy "OSGB members can insert archive files"
on public.osgb_archive_files
for insert
to authenticated
with check (
  user_id = auth.uid()
  and organization_id is not null
  and public.is_osgb_org_role(
    organization_id,
    array['owner', 'admin', 'operations_manager', 'secretary', 'inspector', 'staff']
  )
  and storage_bucket = 'safety_documents'
  and public.is_safe_storage_object_path(storage_path)
  and storage_path like ('osgb-archive/' || company_id::text || '/%')
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id = company_id
      and company.org_id = organization_id
      and coalesce(company.is_deleted, false) = false
  )
);

drop policy if exists "OSGB members can update archive files" on public.osgb_archive_files;
create policy "OSGB members can update archive files"
on public.osgb_archive_files
for update
to authenticated
using (
  organization_id is not null
  and public.is_osgb_org_member(organization_id)
  and (
    user_id = auth.uid()
    or public.is_osgb_org_role(organization_id, array['owner', 'admin', 'operations_manager'])
  )
)
with check (
  organization_id is not null
  and public.is_osgb_org_member(organization_id)
  and (
    user_id = auth.uid()
    or public.is_osgb_org_role(organization_id, array['owner', 'admin', 'operations_manager'])
  )
  and storage_bucket = 'safety_documents'
  and public.is_safe_storage_object_path(storage_path)
  and storage_path like ('osgb-archive/' || company_id::text || '/%')
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id = company_id
      and company.org_id = organization_id
      and coalesce(company.is_deleted, false) = false
  )
);

drop policy if exists "OSGB members can delete archive files" on public.osgb_archive_files;
create policy "OSGB members can delete archive files"
on public.osgb_archive_files
for delete
to authenticated
using (
  organization_id is not null
  and public.is_osgb_org_member(organization_id)
  and (
    user_id = auth.uid()
    or public.is_osgb_org_role(organization_id, array['owner', 'admin', 'operations_manager'])
  )
);
