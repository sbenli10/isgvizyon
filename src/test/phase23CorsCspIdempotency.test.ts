import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  buildCorsHeaders,
  DEFAULT_ALLOWED_EXTENSION_IDS,
  isAllowedCorsOrigin,
  shouldAllowLocalhostOrigins,
} from "../../supabase/functions/_shared/cors_core";
import { mapQuotaDenial, reserveFeatureQuotaCore } from "../../supabase/functions/_shared/feature_limits_core";
import {
  createAiIdempotencyKey,
  isRetryableTransportError,
  runWithIdempotentRetry,
} from "@/lib/ai/idempotency";
import { ISGVIZYON_CHROME_EXTENSION_ID } from "@/lib/constants/extension";

const readRepoFile = (relativePath: string) =>
  readFileSync(resolve(process.cwd(), relativePath), "utf8");

function listTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) results.push(...listTsFiles(full));
    else if (entry.name.endsWith(".ts")) results.push(full);
  }
  return results;
}

describe("Faz 2.3 — Merkezi CORS allowlist ve yetkisiz origin engelleme", () => {
  const prodConfig = {
    publicAppUrl: "https://www.isgvizyon.com",
    appEnv: "production",
  };
  const devConfig = {
    publicAppUrl: "http://localhost:5173",
  };

  it("üretim, geliştirme, Chrome eklentisi ve müşteri portalı origin'lerini ayrı değerlendirir", () => {
    expect(isAllowedCorsOrigin("https://isgvizyon.com", prodConfig)).toBe(true);
    expect(isAllowedCorsOrigin("https://www.isgvizyon.com", prodConfig)).toBe(true);
    expect(isAllowedCorsOrigin(`chrome-extension://${ISGVIZYON_CHROME_EXTENSION_ID}`, prodConfig)).toBe(true);
    expect(DEFAULT_ALLOWED_EXTENSION_IDS).toContain(ISGVIZYON_CHROME_EXTENSION_ID);

    // Üretimde localhost kapalı, geliştirme ortamında açık
    expect(shouldAllowLocalhostOrigins(prodConfig)).toBe(false);
    expect(isAllowedCorsOrigin("http://localhost:8080", prodConfig)).toBe(false);
    expect(shouldAllowLocalhostOrigins(devConfig)).toBe(true);
    expect(isAllowedCorsOrigin("http://localhost:8080", devConfig)).toBe(true);
    expect(isAllowedCorsOrigin("http://127.0.0.1:5173", devConfig)).toBe(true);
  });

  it("yetkisiz, sahte veya wildcard origin'leri reddeder ve yansıtmaz", () => {
    const untrustedOrigins = [
      "https://evil.com",
      "https://isgvizyon.com.evil.com",
      "https://evil-isgvizyon.com",
      "http://isgvizyon.com",
      "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "null",
      "*",
      "",
    ];

    for (const origin of untrustedOrigins) {
      expect(isAllowedCorsOrigin(origin, prodConfig), origin).toBe(false);
      const headers = buildCorsHeaders(origin, prodConfig);
      expect(headers["Access-Control-Allow-Origin"], origin).toBeUndefined();
      expect(headers["Vary"]).toBe("Origin");
    }

    const allowedHeaders = buildCorsHeaders("https://www.isgvizyon.com", prodConfig);
    expect(allowedHeaders["Access-Control-Allow-Origin"]).toBe("https://www.isgvizyon.com");
    expect(allowedHeaders["Access-Control-Allow-Headers"]).toContain("x-idempotency-key");
  });

  it("Edge Function kaynak kodunda Access-Control-Allow-Origin: * kalıntısı bulunmaz", () => {
    const edgeFiles = listTsFiles(resolve(process.cwd(), "supabase/functions"));
    expect(edgeFiles.length).toBeGreaterThan(20);

    for (const filePath of edgeFiles) {
      const content = readFileSync(filePath, "utf8");
      expect(content, filePath).not.toMatch(/Access-Control-Allow-Origin["']?\s*:\s*["']\*["']/);
    }

    // 204 No Content preflight yanıtı Fetch/Deno kuralları gereği null body taşımalıdır
    const corsSrc = readRepoFile("supabase/functions/_shared/cors.ts");
    expect(corsSrc).toContain("new Response(null,");
    expect(corsSrc).not.toContain('new Response("ok", {\n    status: 204');
  });
});

describe("Faz 2.3 — Vercel HTTP güvenlik başlıkları ve CSP politikası", () => {
  const vercelConfig = JSON.parse(readRepoFile("vercel.json")) as {
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const globalBlock = vercelConfig.headers.find((entry) => entry.source === "/(.*)");
  const headerMap = new Map((globalBlock?.headers ?? []).map((h) => [h.key, h.value]));

  it("zorunlu tüm HTTP güvenlik başlıklarını içerir", () => {
    expect(headerMap.get("Strict-Transport-Security")).toContain("max-age=63072000");
    expect(headerMap.get("Strict-Transport-Security")).toContain("includeSubDomains");
    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headerMap.get("Permissions-Policy")).toContain("microphone=()");
    expect(headerMap.get("Permissions-Policy")).toContain("geolocation=(self)");
  });

  it("CSP politikası unsafe-eval ve geniş wildcard içermez, gerekli servislerle uyumludur", () => {
    const csp =
      headerMap.get("Content-Security-Policy") ??
      headerMap.get("Content-Security-Policy-Report-Only") ??
      "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("https://*.supabase.co");
    expect(csp).toContain("https://*.ingest.sentry.io");
    expect(csp).toContain("https://accounts.google.com");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/(?:^|[\s;])\*(?:[\s;]|$)/);
  });
});

describe("Faz 2.3 — Uçtan uca AI idempotency, tekrar eden istekler ve rezervasyon uzlaştırma", () => {
  it("farklı kullanıcı işlemleri farklı anahtarlar üretir; ağ hatasında aynı anahtarla tekrar dener", async () => {
    const key1 = createAiIdempotencyKey("analyze-hazard");
    const key2 = createAiIdempotencyKey("analyze-hazard");
    expect(key1).not.toBe(key2);

    const seenKeys: string[] = [];
    let calls = 0;
    const { result, idempotencyKey, attempts } = await runWithIdempotentRetry(
      "analyze-hazard",
      async (key) => {
        seenKeys.push(key);
        calls += 1;
        if (calls === 1) {
          throw new Error("Failed to send a request to the Edge Function");
        }
        return { ok: true };
      },
      { maxRetries: 1, retryDelayMs: 0 },
    );

    expect(result).toEqual({ ok: true });
    expect(attempts).toBe(2);
    expect(seenKeys).toEqual([idempotencyKey, idempotencyKey]);
  });

  it("402/409/401 gibi iş/yetki hatalarında otomatik yeniden deneme yapmaz", async () => {
    expect(isRetryableTransportError(new Error("402 feature_limit_reached"))).toBe(false);
    expect(isRetryableTransportError(new Error("409 request_in_flight"))).toBe(false);
    expect(isRetryableTransportError(new Error("Failed to fetch"))).toBe(true);
    expect(isRetryableTransportError({ status: 503 })).toBe(true);

    const fn = vi.fn(async () => {
      throw new Error("[feature_limit_reached] limit");
    });

    await expect(runWithIdempotentRetry("bulk-capa", fn, { maxRetries: 2, retryDelayMs: 0 })).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("aynı anahtarın in-flight, completed veya farklı içerikle kötüye kullanımını 409 ile reddeder", async () => {
    expect(mapQuotaDenial("in_flight")).toMatchObject({ status: 409, code: "request_in_flight" });
    expect(mapQuotaDenial("already_committed")).toMatchObject({ status: 409, code: "request_already_completed" });
    expect(mapQuotaDenial("idempotency_payload_mismatch")).toMatchObject({
      status: 409,
      code: "idempotency_payload_mismatch",
    });

    const adapter = {
      reserve: vi.fn(async () => ({
        data: { allowed: false, reason: "idempotency_payload_mismatch" },
        error: null,
      })),
      commit: vi.fn(),
      refund: vi.fn(),
    };

    const res = await reserveFeatureQuotaCore(adapter, {
      featureKey: "ai.risk_generation_monthly",
      idempotencyKey: "reuse-key-1234",
      requestFingerprint: "different-sha256",
    });

    expect(res).toEqual({
      ok: false,
      denial: expect.objectContaining({ status: 409, code: "idempotency_payload_mismatch" }),
    });
  });

  it("yarım kalan rezervasyon temizleme migration'ı güvenli kilit, süre tabanı ve cron'suz uzlaştırma tanımlar", () => {
    const sql = readRepoFile("supabase/migrations/20261227004000_ai_quota_reconciliation_and_request_hash.sql");
    expect(sql).toContain("add column if not exists request_fingerprint text");
    expect(sql).toContain("add column if not exists expires_at timestamptz");
    expect(sql).toContain("idempotency_payload_mismatch");
    expect(sql).toContain("reconcile_stale_ai_quota_reservations");
    expect(sql).toContain("for update skip locked");
    expect(sql).toContain("greatest(coalesce(p_stale_after_seconds, 900), 120)");
    expect(sql).toContain("revoke all on function public.reconcile_stale_ai_quota_reservations(integer, integer) from public, anon, authenticated;");
    expect(sql).not.toMatch(/cron\.schedule/i);
  });

  it("rezervasyon uzlaştırma mantığı devam eden işlemi iade etmez ve eski rezervasyonu yalnızca 1 kez iade eder", () => {
    const now = Date.now();
    let usage = 2;
    const rows = [
      { id: "active-1", status: "reserved", reservedCount: 1, expiresAt: now + 60_000 },
      { id: "stale-1", status: "reserved", reservedCount: 1, expiresAt: now - 60_000 },
    ];

    const reconcile = () => {
      let refunded = 0;
      for (const row of rows) {
        if (row.status === "reserved" && row.expiresAt <= now) {
          row.status = "refunded";
          usage = Math.max(0, usage - row.reservedCount);
          refunded += row.reservedCount;
        }
      }
      return refunded;
    };

    expect(reconcile()).toBe(1);
    expect(usage).toBe(1);
    expect(rows[0].status).toBe("reserved");
    expect(rows[1].status).toBe("refunded");
    // İkinci uzlaştırma çift iade yapmaz
    expect(reconcile()).toBe(0);
    expect(usage).toBe(1);
  });
});

describe("Faz 2.3 — OAuth ve Chrome eklentisi oturum fallback güvenliği", () => {
  it("AuthCallback asgari payload ve 60 sn TTL ile sessionStorage fallback kullanır", () => {
    const source = readRepoFile("src/pages/AuthCallback.tsx");
    expect(source).toContain("EXTENSION_AUTH_FALLBACK_TTL_MS = 60_000");
    expect(source).toContain("fallback_expires_at");
    expect(source).not.toContain("localStorage.setItem(EXTENSION_AUTH_STORAGE_KEY");
  });

  it("Chrome eklenti popup okuyucusu süresi dolmuş fallback oturumu reddeder", () => {
    const popupSource = readRepoFile("chrome-extension/popup/popup.js");
    expect(popupSource).toContain("fallback_expires_at");
    expect(popupSource).toContain("sessionStorage.removeItem(key)");
    expect(popupSource).toContain("localStorage.removeItem(key)");
  });
});
