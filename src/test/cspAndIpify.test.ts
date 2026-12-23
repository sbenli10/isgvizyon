import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("CSP and third-party IP lookup", () => {
  it("does not call api.ipify.org from client session helpers", () => {
    const sessionManager = readFileSync(resolve("src/utils/sessionManager.ts"), "utf8");
    const fingerprint = readFileSync(resolve("src/utils/deviceFingerprint.ts"), "utf8");
    expect(sessionManager).not.toContain("api.ipify.org");
    expect(fingerprint).not.toContain("api.ipify.org");
  });

  it("keeps connect-src limited to required first-party and approved APIs", () => {
    const vercel = readFileSync(resolve("vercel.json"), "utf8");
    expect(vercel).toContain("connect-src");
    expect(vercel).not.toContain("api.ipify.org");
    expect(vercel).toContain("https://*.supabase.co");
  });
});
