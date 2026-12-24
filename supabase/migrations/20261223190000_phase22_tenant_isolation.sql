-- Phase 2.2 tenant isolation hardening.
-- Idempotent and backward-compatible. DO NOT apply to the live database
-- until the owner explicitly approves. Existing certificate objects under
-- logos/, pdf/, and archives/ remain readable only when they belong to a
-- certificate created by the requesting user.

create or replace function public.can_access_certificate_storage_object(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and (
      (storage.foldername(p_name))[1] = auth.uid()::text
      or (
        (storage.foldername(p_name))[1] = 'logos'
        and (storage.foldername(p_name))[2] = auth.uid()::text
      )
      or exists (
        select 1
        from public.certificates c
        where c.created_by = auth.uid()
          and (
            c.logo_url = p_name
            or right(coalesce(c.logo_url, ''), length(p_name) + 1) = '/' || p_name
            or position(p_name in coalesce(c.logo_url, '')) > 0
          )
      )
      or exists (
        select 1
        from public.certificate_participants p
        join public.certificates c on c.id = p.certificate_id
        where c.created_by = auth.uid()
          and p.pdf_path = p_name
      )
      or exists (
        select 1
        from public.certificate_jobs j
        join public.certificates c on c.id = j.certificate_id
        where c.created_by = auth.uid()
          and j.zip_path = p_name
      )
      or (
        (storage.foldername(p_name))[1] in ('pdf', 'archives')
        and exists (
          select 1
          from public.certificates c
          where c.created_by = auth.uid()
            and c.id::text = (storage.foldername(p_name))[2]
        )
      )
      or exists (
        select 1
        from public.companies company
        where (
          company.logo_url = p_name
          or position(p_name in coalesce(company.logo_url, '')) > 0
        )
        and (
          company.user_id = auth.uid()
          or (
            company.organization_id is not null
            and public.is_active_workspace_member(company.organization_id)
          )
        )
      )
    );
$$;

revoke all on function public.can_access_certificate_storage_object(text) from public;
grant execute on function public.can_access_certificate_storage_object(text) to authenticated;

drop policy if exists "Authenticated users can read certificate files" on storage.objects;
drop policy if exists "Authenticated users can upload certificate files" on storage.objects;
drop policy if exists "Authenticated users can update certificate files" on storage.objects;
drop policy if exists "Authenticated users can delete certificate files" on storage.objects;
drop policy if exists "Users can read own certificate files" on storage.objects;
drop policy if exists "Users can upload own certificate files" on storage.objects;
drop policy if exists "Users can update own certificate files" on storage.objects;
drop policy if exists "Users can delete own certificate files" on storage.objects;

create policy "Users can read own certificate files"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'certificate-files'
  and public.can_access_certificate_storage_object(name)
);

create policy "Users can upload own certificate files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'certificate-files'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or (
      (storage.foldername(name))[1] = 'logos'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

create policy "Users can update own certificate files"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'certificate-files'
  and public.can_access_certificate_storage_object(name)
)
with check (
  bucket_id = 'certificate-files'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or (
      (storage.foldername(name))[1] = 'logos'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
    or public.can_access_certificate_storage_object(name)
  )
);

create policy "Users can delete own certificate files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'certificate-files'
  and public.can_access_certificate_storage_object(name)
);

drop policy if exists "Authenticated users can read MYK sync logs" on public.myk_sync_logs;
drop policy if exists "Platform admins can read MYK sync logs" on public.myk_sync_logs;
create policy "Platform admins can read MYK sync logs"
on public.myk_sync_logs
for select
to authenticated
using (public.is_platform_admin());

-- Reports bucket: later migration added bucket-wide authenticated policies that
-- OR with the older owner-folder policies and leak every report file.
drop policy if exists "Reports bucket authenticated read" on storage.objects;
drop policy if exists "Reports bucket authenticated upload" on storage.objects;
drop policy if exists "Reports bucket authenticated update" on storage.objects;
drop policy if exists "Reports bucket authenticated delete" on storage.objects;
drop policy if exists "Reports own files read" on storage.objects;
drop policy if exists "Reports own files upload" on storage.objects;
drop policy if exists "Reports own files update" on storage.objects;
drop policy if exists "Reports own files delete" on storage.objects;

create policy "Reports own files read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
);

create policy "Reports own files upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
);

create policy "Reports own files update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
)
with check (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
);

create policy "Reports own files delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'reports'
  and (
    auth.uid()::text = (storage.foldername(name))[1]
    or auth.uid()::text = (storage.foldername(name))[2]
  )
);

-- Document analysis files were readable by every authenticated user.
drop policy if exists "Document analysis files own read" on storage.objects;
create policy "Document analysis files own read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'document-analysis-files'
  and split_part(name, '/', 1) = auth.uid()::text
);

update storage.buckets
set public = false
where id in (
  'document-analysis-files',
  'risk-assessment-signatures',
  'reports',
  'inspection-photos',
  'risk-item-photos'
);

drop policy if exists "Risk assessment signatures are publicly readable" on storage.objects;
drop policy if exists "Risk assessment signatures own read" on storage.objects;
create policy "Risk assessment signatures own read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'risk-assessment-signatures'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- OSGB archive objects were readable/writable by any authenticated user.
drop policy if exists "OSGB archive authenticated read" on storage.objects;
drop policy if exists "OSGB archive authenticated upload" on storage.objects;
drop policy if exists "OSGB archive authenticated update" on storage.objects;
drop policy if exists "OSGB archive authenticated delete" on storage.objects;
drop policy if exists "OSGB archive org scoped read" on storage.objects;
drop policy if exists "OSGB archive org scoped upload" on storage.objects;
drop policy if exists "OSGB archive org scoped update" on storage.objects;
drop policy if exists "OSGB archive org scoped delete" on storage.objects;

create policy "OSGB archive org scoped read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
);

create policy "OSGB archive org scoped upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
);

create policy "OSGB archive org scoped update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
)
with check (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
);

create policy "OSGB archive org scoped delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'osgb-archive'
  and exists (
    select 1
    from public.isgkatip_companies company
    where company.id::text = (storage.foldername(name))[2]
      and public.is_osgb_org_member(company.org_id)
  )
);

drop policy if exists "Company archive scoped read" on storage.objects;
drop policy if exists "Company archive scoped upload" on storage.objects;
drop policy if exists "Company archive scoped update" on storage.objects;
drop policy if exists "Company archive scoped delete" on storage.objects;

create policy "Company archive scoped read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
);

create policy "Company archive scoped upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
);

create policy "Company archive scoped update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
)
with check (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
);

create policy "Company archive scoped delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'safety_documents'
  and (storage.foldername(name))[1] = 'firma-arsivi'
  and exists (
    select 1
    from public.companies company
    where company.id::text = (storage.foldername(name))[2]
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
);

-- Restrictive write guards. These do not replace existing permissive policies;
-- they AND with them so a missing or overly broad dashboard policy cannot leak.
drop policy if exists "Company writes require active workspace" on public.companies;
create policy "Company writes require active workspace"
on public.companies
as restrictive
for all
to authenticated
using (
  (organization_id is not null and public.is_active_workspace_member(organization_id))
  or (organization_id is null and user_id = auth.uid())
)
with check (
  (organization_id is not null and public.is_active_workspace_member(organization_id))
  or (organization_id is null and user_id = auth.uid())
);

drop policy if exists "Employee writes require active workspace" on public.employees;
create policy "Employee writes require active workspace"
on public.employees
as restrictive
for all
to authenticated
using (
  exists (
    select 1
    from public.companies company
    where company.id = employees.company_id
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
)
with check (
  exists (
    select 1
    from public.companies company
    where company.id = employees.company_id
      and (
        (company.organization_id is not null and public.is_active_workspace_member(company.organization_id))
        or (company.organization_id is null and company.user_id = auth.uid())
      )
  )
);

do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = 'reports'
  ) then
    execute 'alter table public.reports enable row level security';
    execute 'drop policy if exists "Report writes require owner or workspace" on public.reports';
    execute $policy$
      create policy "Report writes require owner or workspace"
      on public.reports
      as restrictive
      for all
      to authenticated
      using (
        user_id = auth.uid()
        or (org_id is not null and public.is_active_workspace_member(org_id))
      )
      with check (
        user_id = auth.uid()
        and (org_id is null or public.is_active_workspace_member(org_id))
      )
    $policy$;
  end if;
end $$;

-- DOF stamps and org images: replace profile.organization_id checks with active
-- workspace membership, and keep user-scoped stamp paths working.
drop policy if exists "DOF images org members read" on storage.objects;
drop policy if exists "DOF images org members upload" on storage.objects;
drop policy if exists "DOF images org members update" on storage.objects;
drop policy if exists "DOF images org members delete" on storage.objects;
drop policy if exists "DOF images workspace scoped read" on storage.objects;
drop policy if exists "DOF images workspace scoped upload" on storage.objects;
drop policy if exists "DOF images workspace scoped update" on storage.objects;
drop policy if exists "DOF images workspace scoped delete" on storage.objects;

create policy "DOF images workspace scoped read"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'dof-images'
  and (
    (
      (storage.foldername(name))[1] = 'stamps'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
    or (
      (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
      and public.is_active_workspace_member(((storage.foldername(name))[1])::uuid)
    )
  )
);

create policy "DOF images workspace scoped upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'dof-images'
  and (
    (
      (storage.foldername(name))[1] = 'stamps'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
    or (
      (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
      and public.is_active_workspace_member(((storage.foldername(name))[1])::uuid)
    )
  )
);

create policy "DOF images workspace scoped update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'dof-images'
  and (
    (
      (storage.foldername(name))[1] = 'stamps'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
    or (
      (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
      and public.is_active_workspace_member(((storage.foldername(name))[1])::uuid)
    )
  )
)
with check (
  bucket_id = 'dof-images'
  and (
    (
      (storage.foldername(name))[1] = 'stamps'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
    or (
      (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
      and public.is_active_workspace_member(((storage.foldername(name))[1])::uuid)
    )
  )
);

create policy "DOF images workspace scoped delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'dof-images'
  and (
    (
      (storage.foldername(name))[1] = 'stamps'
      and (storage.foldername(name))[2] = auth.uid()::text
    )
    or (
      (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
      and public.is_active_workspace_member(((storage.foldername(name))[1])::uuid)
    )
  )
);

