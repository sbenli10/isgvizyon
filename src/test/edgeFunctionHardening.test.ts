import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "../../supabase/functions/security-manifest.json";

const root = resolve(process.cwd(), "supabase/functions");

function source(name: string) {
  return readFileSync(resolve(root, name, "index.ts"), "utf8");
}

const executableFunctions = readdirSync(root)
  .filter((name) => name !== "_shared" && statSync(resolve(root, name)).isDirectory())
  .filter((name) => statSync(resolve(root, name, "index.ts"), { throwIfNoEntry: false }))
  .sort();

describe("Edge Function hardening contracts", () => {
  it("binds CORS to the incoming request on every executable function", () => {
    for (const name of executableFunctions) {
      const text = source(name);
      expect(text, name).toMatch(/bindCorsRequest\(req\)|getCorsHeaders\(req/);
    }
  });

  it("does not return stack traces from function entrypoints", () => {
    for (const name of executableFunctions) {
      const text = source(name);
      expect(text, name).not.toMatch(/return[\s\S]{0,180}stack:\s*error\.stack/);
      expect(text, name).not.toContain("JSON.stringify({ error: error.stack");
    }
  });

  it("keeps organization-scoped functions on the shared access helper", () => {
    for (const name of ["compliance-check", "upload-equipment-excel", "generate-adep-analysis", "certificates-create", "isgkatip-sync"]) {
      expect(source(name), name).toContain("requireOrganizationAccess");
    }
  });

  it("requires platform admin for MYK catalog writes", () => {
    expect(source("myk-sync")).toContain("requirePlatformAdmin");
  });

  it("does not return provider error details to the caller", () => {
    for (const name of [
      "nace-risk-analyze",
      "risk-library-generate",
      "training-questions-generate",
      "work-instruction-generate",
      "evacuation-ai",
      "bulk-capa-analyze",
    ]) {
      const text = source(name);
      expect(text, name).not.toMatch(/jsonResponse\([\s\S]{0,220}details:\s*error\.details/);
      expect(text, name).not.toMatch(/jsonResponse\([\s\S]{0,220}details:\s*lastError\.details/);
    }
  });

  it("does not echo webhook internals to the caller", () => {
    const webhook = source("billing-webhook");
    expect(webhook).toContain("webhook_processing_failed");
    expect(webhook).not.toContain("error: { message }");
  });

  it("classifies every user function as JWT protected in the manifest", () => {
    expect(manifest.user.length).toBeGreaterThan(20);
    for (const name of manifest.user) {
      expect(source(name), name).toContain("requireUserSecurity");
    }
  });
});
