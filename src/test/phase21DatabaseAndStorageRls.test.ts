import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hasControlCharacters } from "@/lib/formatters";

const readRepoFile = (relativePath: string) =>
  readFileSync(resolve(process.cwd(), relativePath), "utf8");

const PROFILES_MIGRATION = "supabase/migrations/20261227001000_harden_profiles_and_sensitive_rpcs.sql";
const STORAGE_MIGRATION = "supabase/migrations/20261227002000_harden_osgb_archive_and_portal_storage_rls.sql";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isSafeStorageObjectPathMirror(objectName: string | null | undefined): boolean {
  if (!objectName || objectName.trim().length === 0) return false;
  if (objectName.startsWith("/") || objectName.endsWith("/")) return false;
  if (objectName.includes("//") || objectName.includes("\\")) return false;
  if (/(^|\/)\.\.(\/|$)/.test(objectName)) return false;
  if (hasControlCharacters(objectName)) return false;
  return true;
}

describe("Faz 2.1 — Migration sıralaması ve bütünlük", () => {
  it("yeni güvenlik migration dosyaları mevcut migration'lardan sonra sıralanır", () => {
    const migrations = readdirSync(resolve(process.cwd(), "supabase/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .sort();

    const previousLatestIdx = migrations.indexOf("20261226160000_restore_authenticated_feature_limits.sql");
    const profilesMigrationIdx = migrations.indexOf("20261227001000_harden_profiles_and_sensitive_rpcs.sql");
    const storageMigrationIdx = migrations.indexOf("20261227002000_harden_osgb_archive_and_portal_storage_rls.sql");

    expect(previousLatestIdx).toBeGreaterThan(-1);
    expect(profilesMigrationIdx).toBeGreaterThan(previousLatestIdx);
    expect(storageMigrationIdx).toBeGreaterThan(profilesMigrationIdx);
  });

  it("yeni migration'lar kullanıcı verisi silmez (DELETE/TRUNCATE/DROP TABLE içermez)", () => {
    for (const file of [PROFILES_MIGRATION, STORAGE_MIGRATION]) {
      const sql = readRepoFile(file);
      expect(sql).not.toMatch(/\b(?:delete\s+from|truncate\s+table|drop\s+table)\b/i);
    }
  });
});

describe("Faz 2.1 — Profil yetki yükseltme engelleme sözleşmeleri", () => {
  const sql = readRepoFile(PROFILES_MIGRATION);

  it("set_profile_workspace RPC yetkisini public, anon ve authenticated rollerinden kaldırır", () => {
    expect(sql).toContain("revoke all on function public.set_profile_workspace(uuid, uuid, text) from public;");
    expect(sql).toContain("revoke all on function public.set_profile_workspace(uuid, uuid, text) from anon;");
    expect(sql).toContain("revoke all on function public.set_profile_workspace(uuid, uuid, text) from authenticated;");
    expect(sql).toContain("grant execute on function public.set_profile_workspace(uuid, uuid, text) to service_role;");
  });

  it("protect_profile_sensitive_fields tüm hassas alanları INSERT ve UPDATE sırasında korur", () => {
    expect(sql).toContain("create or replace function public.protect_profile_sensitive_fields()");
    expect(sql).toContain("if current_user not in ('authenticated', 'anon') then");
    expect(sql).toContain("before insert or update on public.profiles");

    const protectedFields = [
      "is_platform_admin",
      "role",
      "organization_id",
      "active_workspace_id",
      "plan_type",
      "subscription_plan",
      "subscription_status",
      "subscription_started_at",
      "trial_ends_at",
      "is_active",
    ];

    for (const field of protectedFields) {
      expect(sql, `UPDATE koruması: ${field}`).toContain(`new.${field} is distinct from old.${field}`);
    }
  });

  it("meşru backend/yönetici akışlarını (postgres/service_role/SECURITY DEFINER) engellemez", () => {
    expect(sql).toContain("if current_user not in ('authenticated', 'anon') then\n    return new;\n  end if;");
    expect(sql).toContain("enable row level security");
  });

  it("AuthCallback.tsx mevcut kullanıcı profilinde hassas alanları doğrudan güncellemez", () => {
    const callbackSource = readRepoFile("src/pages/AuthCallback.tsx");
    const ensureFnStart = callbackSource.indexOf("async function ensureOAuthProfile");
    const ensureFnEnd = callbackSource.indexOf("export default function AuthCallback");
    const ensureFn = callbackSource.slice(ensureFnStart, ensureFnEnd);

    expect(ensureFn).not.toContain(".upsert(");
    expect(ensureFn).not.toContain("subscription_plan");
    expect(ensureFn).not.toContain("subscription_status");
    expect(ensureFn).not.toContain("organization_id");
    expect(ensureFn).not.toContain("is_platform_admin");
  });
});

describe("Faz 2.1 — OSGB Arşiv ve Müşteri Portalı Storage/Tablo tenant izolasyonu", () => {
  const sql = readRepoFile(STORAGE_MIGRATION);

  it("OSGB arşiv storage politikaları organizasyon üyeliği ve işlem bazlı rol kontrolü uygular", () => {
    expect(sql).toContain('drop policy if exists "OSGB archive authenticated read" on storage.objects;');
    expect(sql).toContain("public.can_access_osgb_archive_object(name, 'read')");
    expect(sql).toContain("public.can_access_osgb_archive_object(name, 'upload')");
    expect(sql).toContain("public.can_access_osgb_archive_object(name, 'update')");
    expect(sql).toContain("public.can_access_osgb_archive_object(name, 'delete')");
    expect(sql).toContain("public.is_osgb_org_member(v_org_id)");
    expect(sql).toContain("public.is_osgb_org_role(");
    expect(sql).toContain("coalesce(c.is_deleted, false) = false");
  });

  it("osgb-client-portal storage politikaları güvenli UUID doğrulaması, şirket-org eşleşmesi ve rol kısıtı içerir", () => {
    expect(sql).toContain("public.can_access_osgb_portal_object(name, 'read')");
    expect(sql).toContain("public.can_access_osgb_portal_object(name, 'update')");
    expect(sql).toContain("public.can_access_osgb_portal_object(name, 'delete')");
    expect(sql).not.toContain("can_access_osgb_portal_object(name, 'upload')");
    expect(sql).not.toContain("((storage.foldername(name))[1])::uuid");
  });

  it("osgb_archive_files tablo RLS politikaları organization_id null bypass'ını ve yol uyumsuzluğunu engeller", () => {
    expect(sql).not.toMatch(/organization_id\s+is\s+null/i);
    expect(sql).toContain("storage_bucket = 'safety_documents'");
    expect(sql).toContain("storage_path like ('osgb-archive/' || company_id::text || '/%')");
    expect(sql).toContain("company.org_id = organization_id");
  });

  it("yardımcı fonksiyonlarda minimum yetki (anon/public revoke) uygulanır", () => {
    for (const fn of [
      "public.is_safe_storage_object_path(text)",
      "public.can_access_osgb_archive_object(text, text)",
      "public.can_access_osgb_portal_object(text, text)",
    ]) {
      expect(sql, fn).toContain(`revoke all on function ${fn} from public;`);
      expect(sql, fn).toContain(`revoke all on function ${fn} from anon;`);
      expect(sql, fn).toContain(`grant execute on function ${fn} to authenticated, service_role;`);
    }
  });

  it("frontend osgbPlatform.ts dosya yolu formatı yeni Storage RLS sözleşmesiyle uyumludur", () => {
    const platformSource = readRepoFile("src/lib/osgbPlatform.ts");
    expect(platformSource).toContain('const OSGB_ARCHIVE_BUCKET = "safety_documents";');
    expect(platformSource).toContain("const storagePath = `osgb-archive/${input.companyId}${folderSegment}/${Date.now()}-${safeFileName}`;");

    const sampleValidPath = "osgb-archive/11111111-1111-4111-8111-111111111111/evraklar/1735000000-rapor.pdf";
    expect(isSafeStorageObjectPathMirror(sampleValidPath)).toBe(true);
    const segments = sampleValidPath.split("/");
    expect(segments[0]).toBe("osgb-archive");
    expect(UUID_REGEX.test(segments[1])).toBe(true);
    expect(segments.length).toBeGreaterThanOrEqual(3);
  });

  it("güvensiz depolama yollarını (traversal, boş segment, backslash, kontrol karakteri) reddeder", () => {
    const unsafePaths = [
      "",
      "/osgb-archive/11111111-1111-4111-8111-111111111111/a.pdf",
      "osgb-archive/11111111-1111-4111-8111-111111111111/",
      "osgb-archive/11111111-1111-4111-8111-111111111111/../22222222-2222-4222-8222-222222222222/secret.pdf",
      "osgb-archive//11111111-1111-4111-8111-111111111111/a.pdf",
      "osgb-archive\\11111111-1111-4111-8111-111111111111\\a.pdf",
      "osgb-archive/11111111-1111-4111-8111-111111111111/a\n.pdf",
    ];

    for (const path of unsafePaths) {
      expect(isSafeStorageObjectPathMirror(path), path).toBe(false);
    }
  });
});
