import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "../../supabase/functions/security-manifest.json";
import {
  constantTimeEqual,
  evaluateOrganizationAccess,
  parseBearerToken,
} from "../../supabase/functions/_shared/security-primitives";

const root = resolve(process.cwd(), "supabase/functions");
const config = readFileSync(resolve(process.cwd(), "supabase/config.toml"), "utf8");

const executableFunctions = readdirSync(root)
  .filter((name) => name !== "_shared" && statSync(resolve(root, name)).isDirectory())
  .filter((name) => statSync(resolve(root, name, "index.ts"), { throwIfNoEntry: false }))
  .sort();

const primaryClassifiedFunctions = [
  ...manifest.user,
  ...manifest.cron,
  ...manifest.webhook,
  ...manifest.public,
  ...manifest.hybridUserCron,
].sort();

function source(name: string) {
  return readFileSync(resolve(root, name, "index.ts"), "utf8");
}

function verifyJwt(name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = config.match(new RegExp(`\\[functions\\.${escaped}\\]([\\s\\S]*?)(?=\\n\\[functions\\.|$)`));
  expect(match, `${name} config.toml içinde tanımlı olmalı`).not.toBeNull();
  return /verify_jwt\s*=\s*true/.test(match?.[1] ?? "");
}

describe("Edge Function güvenlik sözleşmeleri", () => {
  it("bütün çalıştırılabilir fonksiyonları tam bir kez sınıflandırır", () => {
    expect(primaryClassifiedFunctions).toEqual(executableFunctions);
    expect(new Set(primaryClassifiedFunctions).size).toBe(primaryClassifiedFunctions.length);
  });

  it("kullanıcı fonksiyonlarında getUser tabanlı ortak koruma ve gateway JWT kullanır", () => {
    for (const name of manifest.user) {
      expect(source(name), name).toContain("requireUserSecurity");
      expect(verifyJwt(name), name).toBe(true);
    }
  });

  it("cron, webhook, public ve hibrit uçlarda gateway JWT yerine sınıfa özel koruma kullanır", () => {
    for (const name of manifest.cron) {
      expect(source(name), name).toContain("requireCronSecurity");
      expect(verifyJwt(name), name).toBe(false);
    }
    for (const name of manifest.webhook) {
      expect(source(name), name).toContain("requirePublicRequestSecurity");
      expect(source(name), name).toMatch(/signature|constructEvent/i);
      expect(verifyJwt(name), name).toBe(false);
    }
    for (const name of manifest.public) {
      expect(source(name), name).toContain("requirePublicRequestSecurity");
      expect(verifyJwt(name), name).toBe(false);
    }
    for (const name of manifest.hybridUserCron) {
      expect(source(name), name).toContain("requireUserSecurity");
      expect(source(name), name).toContain("requireCronSecurity");
      expect(verifyJwt(name), name).toBe(false);
    }
  });

  it("bütün AI fonksiyonlarında merkezi özellik tüketimi vardır", () => {
    for (const name of manifest.ai) expect(source(name), name).toContain("consumeFeatureOrRespond");
  });
});

describe("Yetkisiz ve organizasyonlar arası erişim kararları", () => {
  it("eksik veya bozuk Authorization başlığını reddeder", () => {
    expect(parseBearerToken(null)).toBeNull();
    expect(parseBearerToken("Basic abc")).toBeNull();
    expect(parseBearerToken("Bearer   ")).toBeNull();
    expect(parseBearerToken("Bearer valid-token")).toBe("valid-token");
  });

  it("başka organizasyona erişimi reddeder", () => {
    expect(evaluateOrganizationAccess({ organizationId: "org-a", role: "admin", memberships: [] }, "org-b"))
      .toEqual({ allowed: false, code: "cross_organization_access" });
  });

  it("aktif üyeliği kabul eder fakat yetersiz rolü reddeder", () => {
    const context = {
      organizationId: "org-a",
      role: "staff",
      memberships: [{ organization_id: "org-b", role: "finance" }],
    };
    expect(evaluateOrganizationAccess(context, "org-b")).toEqual({ allowed: true, organizationId: "org-b", role: "finance" });
    expect(evaluateOrganizationAccess(context, "org-b", ["owner", "admin"]))
      .toEqual({ allowed: false, code: "insufficient_role" });
  });

  it("secret karşılaştırmasını doğru sonuçla tamamlar", async () => {
    await expect(constantTimeEqual("same-secret", "same-secret")).resolves.toBe(true);
    await expect(constantTimeEqual("same-secret", "other-secret")).resolves.toBe(false);
  });
});
