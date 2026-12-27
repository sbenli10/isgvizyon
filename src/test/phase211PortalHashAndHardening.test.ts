import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(__dirname, "../..");
const readRepoFile = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

describe("Faz 2.11 — Portal Hash-Only Cutover & Hardening Contracts", () => {
  it("updates osgb-client-portal-upload to authenticate via SHA-256 access_token_hash first with zero token logging", () => {
    const src = readRepoFile("supabase/functions/osgb-client-portal-upload/index.ts");
    expect(src).toContain('crypto.subtle.digest("SHA-256"');
    expect(src).toContain('.eq("access_token_hash", tokenHash)');
    // Hash lookup must occur before legacy fallback
    expect(src.indexOf('.eq("access_token_hash", tokenHash)')).toBeLessThan(
      src.indexOf('.eq("access_token", token)'),
    );
    // Must never log plaintext token or hash
    expect(src).not.toMatch(/console\.\w+\([^)]*(?:token|tokenHash)/i);
  });

  it("prepares 20261227007000 for hash-only portal token issuance without deleting existing customer links", () => {
    const sql = readRepoFile(
      "supabase/migrations/20261227007000_osgb_portal_hash_only_token_issuance.sql",
    );
    const dollarCount = (sql.match(/\$\$/g) || []).length;
    expect(dollarCount % 2).toBe(0);
    expect(sql).toContain("alter column access_token drop not null");
    expect(sql).toContain("hash_and_strip_osgb_portal_token");
    expect(sql).toContain("extensions.gen_random_bytes(32)");
    expect(sql).toContain("public.is_osgb_org_member(v_link.organization_id)");
    expect(sql).toContain("set access_token = null");
    expect(sql).toContain("access_token_hash = v_token_hash");
    expect(sql).toContain("revoke all on function public.issue_osgb_client_portal_link_access(uuid) from public, anon;");
    expect(sql).not.toMatch(/delete\s+from\s+public\.osgb_client_portal_links/i);
  });

  it("validates Chrome extension manifest targets verified live Supabase project without localhost origins", () => {
    const manifest = JSON.parse(readRepoFile("chrome-extension/manifest.json"));
    const perms: string[] = manifest.host_permissions || [];
    expect(perms.some((p) => p.includes("elmdzekyyoepdrpnfppn.supabase.co"))).toBe(true);
    expect(perms.some((p) => p.includes("localhost") || p.includes("127.0.0.1"))).toBe(false);
    expect(perms.some((p) => p.includes("zjzuzpaiiftigpiejqui"))).toBe(false);
  });
});
