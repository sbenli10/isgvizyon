import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  sanitizeSentryBreadcrumb,
  sanitizeSentryEvent,
  scrubSensitiveString,
} from "@/lib/sentry";
import {
  assertSafeLoadTarget,
  LOAD_SCENARIOS,
} from "../../scripts/load-test/run-load-test.mjs";

describe("Faz 5 — Observability & KVKK Telemetry Scrubbing", () => {
  it("scrubSensitiveString redacts JWTs, Bearer tokens, emails, and sensitive query params", () => {
    const raw =
      "Authorization Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig for user@example.com?access_token=abc123&email=test@corp.tr";
    const scrubbed = scrubSensitiveString(raw);
    expect(scrubbed).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
    expect(scrubbed).not.toContain("user@example.com");
    expect(scrubbed).not.toContain("abc123");
    expect(scrubbed).not.toContain("test@corp.tr");
    expect(scrubbed).toContain("[redacted]");
  });

  it("sanitizeSentryEvent strips PII user fields, cookies, request data, and auth headers", () => {
    const sanitized = sanitizeSentryEvent({
      message: "Failed for ahmet@firma.com.tr",
      user: { id: "user-uuid-1", email: "ahmet@firma.com.tr", username: "ahmet" },
      request: {
        url: "https://www.isgvizyon.com/auth/callback?code=secretcode123",
        headers: {
          Authorization: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def",
          "Content-Type": "application/json",
        },
        cookies: { session: "secret" },
        data: { tc_no: "12345678901" },
      },
      extra: {
        refresh_token: "rt_secret",
        tc_no: "12345678901",
        safeFlag: true,
      },
    });

    expect(sanitized.user).toEqual({ id: "user-uuid-1" });
    expect(sanitized.message).not.toContain("ahmet@firma.com.tr");
    expect((sanitized.request as Record<string, unknown>).cookies).toBeUndefined();
    expect((sanitized.request as Record<string, unknown>).data).toBeUndefined();
    expect(String((sanitized.request as Record<string, unknown>).url)).not.toContain("secretcode123");
    expect(JSON.stringify(sanitized)).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
    expect(JSON.stringify(sanitized)).not.toContain("rt_secret");
    expect(JSON.stringify(sanitized)).not.toContain("12345678901");
    expect((sanitized.extra as Record<string, unknown>).safeFlag).toBe(true);
  });

  it("sanitizeSentryBreadcrumb scrubs tokens and emails from breadcrumb messages and data", () => {
    const crumb = sanitizeSentryBreadcrumb({
      category: "http",
      message: "GET /profiles for ali@osgb.com.tr",
      data: { token: "secret-token", status: 503 },
    });
    expect(crumb.message).not.toContain("ali@osgb.com.tr");
    expect((crumb.data as Record<string, unknown>).token).toBe("[redacted]");
    expect((crumb.data as Record<string, unknown>).status).toBe(503);
  });

  it("AuthContext only passes pseudonymized user id (never email) to Sentry.setUser", () => {
    const authSrc = readFileSync(resolve(process.cwd(), "src/contexts/AuthContext.tsx"), "utf8");
    const match = authSrc.match(/Sentry\.setUser\(([\s\S]*?)\);/);
    expect(match).not.toBeNull();
    expect(match![1]).toContain("id: nextSession.user.id");
    expect(match![1]).not.toContain("email");
  });
});

describe("Faz 5 — Isolated Load Harness Safety Guardrails", () => {
  it("blocks production domains and paid provider hosts fail-closed", () => {
    expect(() => assertSafeLoadTarget("https://www.isgvizyon.com")).toThrow(/BLOCKED/);
    expect(() => assertSafeLoadTarget("https://isgvizyon.com")).toThrow(/BLOCKED/);
    expect(() => assertSafeLoadTarget("https://elmdzekyyoepdrpnfppn.supabase.co")).toThrow(/BLOCKED/);
    expect(() => assertSafeLoadTarget("https://generativelanguage.googleapis.com")).toThrow(/BLOCKED/);
    expect(() => assertSafeLoadTarget("https://api.stripe.com")).toThrow(/BLOCKED/);
    expect(() => assertSafeLoadTarget("https://preview-123.vercel.app")).toThrow(/BLOCKED/);
  });

  it("allows loopback isolated targets and defines all 10 required enterprise scenarios", () => {
    expect(assertSafeLoadTarget("http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321");
    expect(assertSafeLoadTarget("http://localhost:8080")).toBe("http://localhost:8080");
    expect(LOAD_SCENARIOS.length).toBe(10);
  });
});
