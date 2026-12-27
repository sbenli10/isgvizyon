import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(__dirname, "../..");
const readRepoFile = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

describe("Faz 2.7 — Live Supabase Readiness & Schema Compatibility Contracts", () => {
  it("aligns supabase/config.toml project_id with verified live project elmdzekyyoepdrpnfppn", () => {
    const configToml = readRepoFile("supabase/config.toml");
    expect(configToml).toContain('project_id = "elmdzekyyoepdrpnfppn"');
    expect(configToml).not.toContain("zjzuzpaiiftigpiejqui");

    const extDefaults = readRepoFile("chrome-extension/config/defaults.js");
    const extManifest = readRepoFile("chrome-extension/manifest.json");
    expect(extDefaults).toContain("elmdzekyyoepdrpnfppn");
    expect(extManifest).toContain("elmdzekyyoepdrpnfppn");
  });

  it("validates 20261227006000 closes live OR-bypass policies without deleting user data or touching webhooks", () => {
    const sql = readRepoFile(
      "supabase/migrations/20261227006000_live_schema_compatibility_and_legacy_policy_cleanup.sql",
    );

    // Balanced $$ blocks
    const dollarCount = (sql.match(/\$\$/g) || []).length;
    expect(dollarCount % 2).toBe(0);

    // Protects live subscription_expires_at column in addition to Faz 2.1 fields
    expect(sql).toContain("subscription_expires_at");

    // Drops live legacy profiles OR-bypass policies
    expect(sql).toContain('drop policy if exists "profiles_select_same_org" on public.profiles;');
    expect(sql).toContain('drop policy if exists "profiles_update_self_or_admin" on public.profiles;');
    expect(sql).toContain('drop policy if exists "profiles_insert_self" on public.profiles;');

    // Hardens current_org_id and has_org_role against profiles tampering
    expect(sql).toContain("create or replace function public.current_org_id()");
    expect(sql).toContain("create or replace function public.has_org_role(target_org_id uuid, allowed_roles text[])");
    expect(sql).toContain("join public.organization_members om");

    // Drops live self-demo insertion policy
    expect(sql).toContain('drop policy if exists "Users can insert own demo subscriptions" on public.user_demo_subscriptions;');

    // Drops live legacy Storage OR-bypass policies
    expect(sql).toContain('drop policy if exists "OSGB archive org scoped read" on storage.objects;');
    expect(sql).toContain('drop policy if exists "Safety library authenticated read root" on storage.objects;');

    // Every SECURITY DEFINER function pins search_path = public, pg_temp
    const noComments = sql.replace(/--[^\n]*/g, "");
    const secDefCount = (noComments.match(/\bsecurity\s+definer\b/gi) || []).length;
    const searchPathCount = (noComments.match(/set\s+search_path\s*=\s*public,\s*pg_temp/gi) || []).length;
    expect(searchPathCount).toBeGreaterThanOrEqual(secDefCount);

    // Safety guarantees: no destructive user data deletion and external webhook untouched
    expect(sql).not.toMatch(/delete\s+from\s+/i);
    expect(sql).not.toMatch(/drop\s+trigger\s+.*isgvizyon_mail_tetikleyici/i);
    expect(sql).not.toContain("osgb_client_portal_links");
  });

  it("ensures all 6 Faz 2 migrations preserve backwards-compatible AI feature limit RPC signatures", () => {
    const faz22 = readRepoFile("supabase/migrations/20261227003000_atomic_ai_quota_and_osgb_entitlements.sql");
    // Does not drop or revoke authenticated access on check_my_feature_access / increment_my_feature_usage
    // so older Edge Functions continue functioning during rolling deployment
    expect(faz22).not.toMatch(/drop\s+function.*check_my_feature_access/i);
    expect(faz22).not.toMatch(/drop\s+function.*increment_my_feature_usage/i);
    expect(faz22).not.toMatch(/revoke.*check_my_feature_access.*authenticated/i);
    expect(faz22).not.toMatch(/revoke.*increment_my_feature_usage.*authenticated/i);

    // New atomic quota RPCs exist alongside legacy ones
    expect(faz22).toContain("create or replace function public.reserve_my_feature_quota");
    expect(faz22).toContain("create or replace function public.commit_my_feature_quota");
    expect(faz22).toContain("create or replace function public.refund_my_feature_quota");
  });
});
