-- Faz 2.11-A (Aşama 2): OSGB müşteri portalı hash-only token üretimi ve
-- yeni kayıtlarda düz metin access_token saklanmasının engellenmesi.
--
-- Ön Koşul:
--   - osgb-client-portal-upload Edge Function'ı access_token_hash doğrulamasıyla
--     canlıya dağıtılmış olmalıdır (Faz 2.11-A Aşama 1).
--   - Canlı doğrulama: mevcut 2/2 aktif portal kaydının access_token_hash değeri
--     SHA-256(access_token) ile eşleşmektedir (müşteri linkleri bozulmaz).
--
-- Not: Bu migration mevcut 2 kaydın düz metin access_token alanını otomatik
-- silmez; Aşama 4 temizliği yalnızca hash-only yükleme/erişim canlıda
-- doğrulandıktan sonra ayrı kontrollü adımla çalıştırılır.

alter table public.osgb_client_portal_links
  alter column access_token drop not null;

-- Yeni INSERT veya access_token güncellemesinde token'ı otomatik SHA-256 hash'e
-- çevirip düz metin sütununu NULL bırak (sıfır plaintext kalıcılığı).
create or replace function public.hash_and_strip_osgb_portal_token()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if new.access_token is not null and length(trim(new.access_token)) > 0 then
    new.access_token_hash := encode(
      extensions.digest(convert_to(trim(new.access_token), 'UTF8'), 'sha256'),
      'hex'
    );
    new.access_token := null;
  end if;

  return new;
end;
$$;

revoke all on function public.hash_and_strip_osgb_portal_token() from public, anon, authenticated;

drop trigger if exists trg_hash_and_strip_osgb_portal_token on public.osgb_client_portal_links;
create trigger trg_hash_and_strip_osgb_portal_token
before insert or update of access_token on public.osgb_client_portal_links
for each row
execute function public.hash_and_strip_osgb_portal_token();

-- Portal link yenileme RPC'si: 32 bayt CSPRNG token üretir, DB'de yalnızca
-- access_token_hash saklar ve düz metin token'ı yalnızca ilk yanıtta döndürür.
create or replace function public.issue_osgb_client_portal_link_access(p_link_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions, pg_temp
as $$
declare
  v_link public.osgb_client_portal_links%rowtype;
  v_token text;
  v_token_hash text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select *
  into v_link
  from public.osgb_client_portal_links
  where id = p_link_id;

  if not found then
    raise exception 'Portal link not found' using errcode = 'P0002';
  end if;

  if not public.is_osgb_org_member(v_link.organization_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_token_hash := encode(extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex');

  update public.osgb_client_portal_links
  set access_token = null,
      access_token_hash = v_token_hash,
      updated_at = now()
  where id = v_link.id;

  return jsonb_build_object(
    'access_token', v_token,
    'storage_mode', 'hash_only'
  );
end;
$$;

revoke all on function public.issue_osgb_client_portal_link_access(uuid) from public, anon;
grant execute on function public.issue_osgb_client_portal_link_access(uuid) to authenticated, service_role;
