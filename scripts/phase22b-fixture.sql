-- Disposable PostgreSQL only. Synthetic records; no production connection.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema storage;
create schema private;
create schema extensions;
create extension pgcrypto schema extensions;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select coalesce((string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/'))-1], '{}'::text[])
$$;
create table storage.objects(bucket_id text, name text, owner_id text);
alter table storage.objects enable row level security;
create table storage.buckets(id text, public bool);
create table profiles(id uuid,organization_id uuid,active_workspace_id uuid, is_active bool, is_platform_admin bool);
create table organization_members(user_id uuid, organization_id uuid, status text);
create table companies(id uuid, user_id uuid, organization_id uuid, is_active bool, name text);
create table employees(id uuid, company_id uuid, user_id uuid, is_active bool, start_date date, first_name text, last_name text, job_title text);
create table risk_assessments(id uuid, user_id uuid, company_id uuid, org_id uuid, is_deleted bool);
create table risk_items(id uuid, assessment_id uuid, status text, deadline date, hazard text, risk text);
create table inspections(id uuid,user_id uuid,company_id uuid,org_id uuid,location_name text);
create table findings(id uuid,inspection_id uuid,user_id uuid,description text,due_date date,is_resolved bool);
create table adep_plans(id uuid,user_id uuid,company_id uuid,org_id uuid,company_name text,plan_name text,next_review_date date,is_deleted bool,is_active bool);
create table notifications(id uuid primary key default gen_random_uuid(),user_id uuid,type text,category text,title text,message text,
  action_url text,action_label text,related_id uuid,related_table text,priority text,metadata jsonb,
  is_read bool default false,read_at timestamptz,created_at timestamptz default now(),expires_at timestamptz);
create table osgb_field_notification_events(notification_id uuid references notifications(id) on delete set null);
create table capa_notification_events(notification_id uuid references notifications(id) on delete set null);
create table incident_notification_events(notification_id uuid references notifications(id) on delete set null);
create table certificates(id uuid, created_by uuid, logo_url text);
create table certificate_participants(certificate_id uuid, pdf_path text);
create table certificate_jobs(certificate_id uuid, zip_path text);
create table myk_sync_logs(id uuid);
alter table myk_sync_logs enable row level security;
create table organizations(id uuid,name text);
create table isgkatip_companies(id uuid,org_id uuid,company_name text,hazard_class text,employee_count int,is_deleted bool,is_osgb_managed bool);
create table osgb_company_portal_accounts(id uuid,user_id uuid,organization_id uuid,company_id uuid,username text,
  password_hash text,password_plain text,failed_login_count int,locked_until timestamptz,last_login_at timestamptz,updated_at timestamptz,is_active bool default true);
create table osgb_client_portal_links(id uuid default gen_random_uuid(),organization_id uuid,company_id uuid,access_token text,
  access_token_hash text,portal_status text,created_by uuid,created_at timestamptz default now(),expires_at timestamptz,
  contact_name text,contact_email text,last_viewed_at timestamptz);
create table osgb_required_documents(id uuid,organization_id uuid,company_id uuid,document_type text,required_reason text,
  risk_if_missing text, due_date date,delay_days int,risk_level text,status text);
grant usage on schema storage,auth to authenticated;
grant select, insert,update,delete on storage.objects to authenticated;
grant select on companies,isgkatip_companies to authenticated;
grant select on notifications to authenticated;
create policy "Reports bucket authenticated read" on storage.objects for select to authenticated using (true);
create policy "Kullanıcılar dosyaları görebilir" on storage.objects for select to authenticated using (true);
create policy "Authenticated users can delete certificate files" on storage.objects for delete to authenticated using (true);
