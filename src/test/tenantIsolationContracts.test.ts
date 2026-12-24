import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migrationsDir = resolve(process.cwd(), "supabase/migrations");
const phase22 = readFileSync(resolve(migrationsDir, "20261223190000_phase22_tenant_isolation.sql"), "utf8");

function latestMigrationSql() {
  return readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => readFileSync(resolve(migrationsDir, name), "utf8"))
    .join("\n\n");
}

describe("tenant isolation contracts", () => {
  it("ships an owner-approval migration that closes known storage leaks", () => {
    expect(phase22).toContain("DO NOT apply to the live database");
    expect(phase22).toContain("Users can read own certificate files");
    expect(phase22).toContain("can_access_certificate_storage_object");
    expect(phase22).toContain('drop policy if exists "Reports bucket authenticated read"');
    expect(phase22).toContain('drop policy if exists "Document analysis files own read"');
    expect(phase22).toContain("split_part(name, '/', 1) = auth.uid()::text");
    expect(phase22).toContain('drop policy if exists "OSGB archive authenticated read"');
    expect(phase22).toContain("is_osgb_org_member(company.org_id)");
    expect(phase22).toContain("firma-arsivi");
    expect(phase22).toContain("Platform admins can read MYK sync logs");
    expect(phase22).toContain("Company writes require active workspace");
    expect(phase22).toContain("Employee writes require active workspace");
    expect(phase22).toContain("DOF images workspace scoped read");
    expect(phase22).toContain("inspection-photos");
    expect(phase22).toContain("risk-item-photos");
  });

  it("does not leave the latest certificate storage policy bucket-wide", () => {
    const sql = latestMigrationSql();
    const lastCertificateRead = sql.lastIndexOf("Users can read own certificate files");
    expect(lastCertificateRead).toBeGreaterThan(-1);
    expect(sql.slice(lastCertificateRead, lastCertificateRead + 400)).toContain("can_access_certificate_storage_object");
  });

  it("keeps company and employee reads behind active workspace membership", () => {
    const sql = latestMigrationSql();
    expect(sql).toContain("Company reads require active workspace");
    expect(sql).toContain("Employee reads require active workspace");
    expect(sql).toContain("is_active_workspace_member(organization_id)");
  });

  it("keeps certificate table access owner-scoped", () => {
    const sql = readFileSync(resolve(migrationsDir, "20260311140000_add_certificate_system.sql"), "utf8");
    expect(sql).toContain("auth.uid() = created_by");
    expect(sql).toContain("c.created_by = auth.uid()");
  });
});
