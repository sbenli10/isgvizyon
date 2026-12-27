import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import manifest from "../../supabase/functions/security-manifest.json";
import {
  executeWithReservedQuotaCore,
  normalizeIdempotencyKey,
  reserveFeatureQuotaCore,
  type FeatureQuotaRpcAdapter,
  type ProviderCostMetadata,
} from "../../supabase/functions/_shared/feature_limits_core";

const readRepoFile = (relativePath: string) =>
  readFileSync(resolve(process.cwd(), relativePath), "utf8");

const MIGRATION_22 = "supabase/migrations/20261227003000_atomic_ai_quota_and_osgb_entitlements.sql";

type SimulatedReservation = {
  id: string;
  orgId: string;
  userId: string;
  featureKey: string;
  idempotencyKey: string;
  reservedCount: number;
  status: "reserved" | "committed" | "refunded";
  failureReason: string | null;
  providerMetadata: ProviderCostMetadata;
};

/**
 * PostgreSQL'deki pg_advisory_xact_lock + ai_quota_reservations durum makinesini
 * bellek içi birim testleri için simüle eder (gerçek PG çoklu bağlantı testi değildir).
 */
class InMemoryAtomicQuotaStore {
  usage = new Map<string, number>();
  reservations = new Map<string, SimulatedReservation>();
  idempotencyIndex = new Map<string, string>();
  limits = new Map<string, number | null>();
  expiredOrgs = new Set<string>();
  private lockQueue = Promise.resolve();
  private seq = 0;

  private withAdvisoryLock<T>(fn: () => Promise<T> | T): Promise<T> {
    const next = this.lockQueue.then(fn, fn);
    this.lockQueue = next.then(() => undefined, () => undefined);
    return next;
  }

  getUsage(orgId: string, featureKey: string) {
    return this.usage.get(`${orgId}:${featureKey}`) ?? 0;
  }

  adapterFor(actor: { orgId: string; userId: string }): FeatureQuotaRpcAdapter {
    return {
      reserve: async ({ featureKey, idempotencyKey, byCount }) =>
        this.withAdvisoryLock(async () => {
          // Gerçekçi asenkron zamanlama kayması ekle (TOCTOU altında bozulurdu)
          await Promise.resolve();
          const idemKey = `${actor.orgId}:${featureKey}:${idempotencyKey}`;
          const existingId = this.idempotencyIndex.get(idemKey);

          if (existingId) {
            const existing = this.reservations.get(existingId)!;
            if (existing.userId !== actor.userId) {
              return { data: { allowed: false, reason: "idempotency_conflict" }, error: null };
            }
            if (existing.status === "refunded") {
              return {
                data: {
                  allowed: false,
                  reason: "already_refunded",
                  reservation_id: existing.id,
                  status: existing.status,
                  replayed: true,
                },
                error: null,
              };
            }
            return {
              data: {
                allowed: true,
                reason: "replayed",
                reservation_id: existing.id,
                status: existing.status,
                replayed: true,
                usage_count: this.getUsage(actor.orgId, featureKey),
              },
              error: null,
            };
          }

          if (this.expiredOrgs.has(actor.orgId)) {
            return { data: { allowed: false, reason: "subscription_expired" }, error: null };
          }

          const limit = this.limits.get(`${actor.orgId}:${featureKey}`);
          if (limit === undefined) {
            return { data: { allowed: false, reason: "disabled" }, error: null };
          }

          const current = this.getUsage(actor.orgId, featureKey);
          if (limit !== null && current + byCount > limit) {
            return {
              data: {
                allowed: false,
                reason: "limit_reached",
                usage_count: current,
                limit_value: limit,
              },
              error: null,
            };
          }

          const nextUsage = current + byCount;
          this.usage.set(`${actor.orgId}:${featureKey}`, nextUsage);
          const id = `res-${++this.seq}`;
          this.reservations.set(id, {
            id,
            orgId: actor.orgId,
            userId: actor.userId,
            featureKey,
            idempotencyKey,
            reservedCount: byCount,
            status: "reserved",
            failureReason: null,
            providerMetadata: {},
          });
          this.idempotencyIndex.set(idemKey, id);

          return {
            data: {
              allowed: true,
              reason: "reserved",
              reservation_id: id,
              status: "reserved",
              replayed: false,
              org_id: actor.orgId,
              usage_count: nextUsage,
              limit_value: limit,
            },
            error: null,
          };
        }),

      commit: async ({ reservationId, providerMetadata }) =>
        this.withAdvisoryLock(() => {
          const res = this.reservations.get(reservationId);
          if (!res) return { data: { committed: false, reason: "reservation_not_found" }, error: null };
          if (res.orgId !== actor.orgId || res.userId !== actor.userId) {
            return { data: { committed: false, reason: "forbidden" }, error: null };
          }
          if (res.status === "committed") {
            return { data: { committed: true, already_finalized: true, status: "committed" }, error: null };
          }
          if (res.status === "refunded") {
            return { data: { committed: false, already_finalized: true, status: "refunded", reason: "already_refunded" }, error: null };
          }
          res.status = "committed";
          res.providerMetadata = providerMetadata ?? {};
          return { data: { committed: true, already_finalized: false, status: "committed" }, error: null };
        }),

      refund: async ({ reservationId, failureReason, providerMetadata }) =>
        this.withAdvisoryLock(() => {
          const res = this.reservations.get(reservationId);
          if (!res) return { data: { refunded: false, reason: "reservation_not_found" }, error: null };
          if (res.orgId !== actor.orgId || res.userId !== actor.userId) {
            return { data: { refunded: false, reason: "forbidden" }, error: null };
          }
          if (res.status === "refunded") {
            return { data: { refunded: false, already_refunded: true, status: "refunded" }, error: null };
          }
          if (res.status === "committed") {
            return { data: { refunded: false, already_refunded: false, status: "committed", reason: "already_committed" }, error: null };
          }
          const usageKey = `${res.orgId}:${res.featureKey}`;
          const current = this.usage.get(usageKey) ?? 0;
          this.usage.set(usageKey, Math.max(0, current - res.reservedCount));
          res.status = "refunded";
          res.failureReason = failureReason;
          res.providerMetadata = providerMetadata ?? {};
          return { data: { refunded: true, already_refunded: false, status: "refunded" }, error: null };
        }),
    };
  }
}

describe("Faz 2.2 — Atomik AI kota yaşam döngüsü, idempotency ve iade", () => {
  it("kota sınırına ulaşıldığında 402 döner ve AI çağrısını çalıştırmaz", async () => {
    const store = new InMemoryAtomicQuotaStore();
    store.limits.set("org-a:ai.risk_generation_monthly", 2);
    const adapter = store.adapterFor({ orgId: "org-a", userId: "user-1" });
    const executor = vi.fn(async () => ({ ok: true, result: "ok" }));

    const r1 = await executeWithReservedQuotaCore(adapter, { featureKey: "ai.risk_generation_monthly" }, executor);
    const r2 = await executeWithReservedQuotaCore(adapter, { featureKey: "ai.risk_generation_monthly" }, executor);
    const r3 = await executeWithReservedQuotaCore(adapter, { featureKey: "ai.risk_generation_monthly" }, executor);

    expect(r1.denied).toBe(false);
    expect(r2.denied).toBe(false);
    expect(r3).toEqual({
      denied: true,
      denial: expect.objectContaining({ status: 402, code: "feature_limit_reached" }),
    });
    expect(executor).toHaveBeenCalledTimes(2);
    expect(store.getUsage("org-a", "ai.risk_generation_monthly")).toBe(2);
  });

  it("eş zamanlı AI isteklerinde atomik kilitleme ile kota sınırını aşmaz", async () => {
    const store = new InMemoryAtomicQuotaStore();
    store.limits.set("org-a:ai.risk_generation_monthly", 3);
    const adapter = store.adapterFor({ orgId: "org-a", userId: "user-1" });

    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        executeWithReservedQuotaCore(
          adapter,
          { featureKey: "ai.risk_generation_monthly", idempotencyKey: `burst-req-000${idx}` },
          async () => ({ ok: true, result: idx, providerMetadata: { provider: "gemini", model: "gemini-2.5-flash" } }),
        ),
      ),
    );

    const allowedCount = results.filter((item) => !item.denied).length;
    const deniedCount = results.filter((item) => item.denied).length;

    expect(allowedCount).toBe(3);
    expect(deniedCount).toBe(7);
    expect(store.getUsage("org-a", "ai.risk_generation_monthly")).toBe(3);
  });

  it("başarısız API çağrısı, timeout ve ağ kesintisinde kotayı iade eder ve sağlayıcı maliyet verisini ayrı saklar", async () => {
    const store = new InMemoryAtomicQuotaStore();
    store.limits.set("org-a:ai.risk_generation_monthly", 5);
    const adapter = store.adapterFor({ orgId: "org-a", userId: "user-1" });

    // 1) HTTP 503 / downstream hata yanıtı
    const failedHttp = await executeWithReservedQuotaCore(
      adapter,
      { featureKey: "ai.risk_generation_monthly", idempotencyKey: "req-fail-http-503" },
      async () => ({
        ok: false,
        result: { status: 503 },
        failureReason: "provider_overloaded",
        providerMetadata: { provider: "gemini", httpStatus: 503, model: "gemini-2.5-flash" },
      }),
    );
    expect(failedHttp.denied).toBe(false);
    if ("lease" in failedHttp) {
      expect(failedHttp.refunded).toBe(true);
      expect(failedHttp.lease.status).toBe("refunded");
    }
    expect(store.getUsage("org-a", "ai.risk_generation_monthly")).toBe(0);

    // 2) Timeout / ağ hatası fırlatması
    await expect(
      executeWithReservedQuotaCore(
        adapter,
        { featureKey: "ai.risk_generation_monthly", idempotencyKey: "req-timeout-001" },
        async () => {
          throw new DOMException("The operation timed out", "AbortError");
        },
      ),
    ).rejects.toThrow(/timed out/i);

    expect(store.getUsage("org-a", "ai.risk_generation_monthly")).toBe(0);
    const timeoutRes = Array.from(store.reservations.values()).find((r) => r.idempotencyKey === "req-timeout-001");
    expect(timeoutRes?.status).toBe("refunded");
    expect(timeoutRes?.failureReason).toContain("AbortError");
    expect(timeoutRes?.providerMetadata.errorCode).toBe("AbortError");
  });

  it("tekrarlanan aynı idempotencyKey ikinci kez kota tüketmez; iade edilmiş anahtar tekrar kullanılamaz", async () => {
    const store = new InMemoryAtomicQuotaStore();
    store.limits.set("org-a:ai.risk_generation_monthly", 5);
    const adapter = store.adapterFor({ orgId: "org-a", userId: "user-1" });

    const first = await reserveFeatureQuotaCore(adapter, {
      featureKey: "ai.risk_generation_monthly",
      idempotencyKey: "same-request-key-1234",
    });
    const replay = await reserveFeatureQuotaCore(adapter, {
      featureKey: "ai.risk_generation_monthly",
      idempotencyKey: "same-request-key-1234",
    });

    expect(first.ok).toBe(true);
    expect(replay.ok).toBe(true);
    if (replay.ok) {
      expect(replay.lease.replayed).toBe(true);
    }
    expect(store.getUsage("org-a", "ai.risk_generation_monthly")).toBe(1);

    if (first.ok) {
      await first.lease.refund("network_reset");
    }
    expect(store.getUsage("org-a", "ai.risk_generation_monthly")).toBe(0);

    const afterRefund = await reserveFeatureQuotaCore(adapter, {
      featureKey: "ai.risk_generation_monthly",
      idempotencyKey: "same-request-key-1234",
    });
    expect(afterRefund).toEqual({
      ok: false,
      denial: expect.objectContaining({ status: 409, code: "idempotency_conflict" }),
    });
  });

  it("çift kota iadesi ve commit sonrası iade denemeleri kotayı bozmaz (idempotent)", async () => {
    const store = new InMemoryAtomicQuotaStore();
    store.limits.set("org-a:ai.risk_generation_monthly", 5);
    const adapter = store.adapterFor({ orgId: "org-a", userId: "user-1" });

    // 1) Başarılı 1. kullanım + başarısız 2. kullanım -> çift iade yalnızca 1 birim düşer
    const res1 = await reserveFeatureQuotaCore(adapter, { featureKey: "ai.risk_generation_monthly", idempotencyKey: "ok-request-0001" });
    const res2 = await reserveFeatureQuotaCore(adapter, { featureKey: "ai.risk_generation_monthly", idempotencyKey: "fail-request-0002" });
    expect(store.getUsage("org-a", "ai.risk_generation_monthly")).toBe(2);

    if (res1.ok) {
      await res1.lease.commit({ provider: "gemini", model: "gemini-2.5-flash" });
      // Commit edilmiş rezervasyon iade edilemez
      expect(await res1.lease.refund("late_refund_attempt")).toBe(false);
    }

    if (res2.ok) {
      const [firstRefund, secondRefund] = await Promise.all([
        res2.lease.refund("timeout"),
        res2.lease.refund("timeout_retry"),
      ]);
      const thirdRefund = await res2.lease.refund("timeout_retry_2");
      expect(firstRefund || secondRefund).toBe(true);
      expect(thirdRefund).toBe(false);
    }

    // Yalnızca res2'nin 1 birimi iade edilmiş, res1'in 1 birimi korunmuş olmalı
    expect(store.getUsage("org-a", "ai.risk_generation_monthly")).toBe(1);
  });

  it("organizasyonlar arası izolasyon ve süresi dolmuş abonelik engeli çalışır", async () => {
    const store = new InMemoryAtomicQuotaStore();
    store.limits.set("org-a:ai.risk_generation_monthly", 1);
    store.limits.set("org-b:ai.risk_generation_monthly", 2);
    store.expiredOrgs.add("org-expired");

    const adapterA = store.adapterFor({ orgId: "org-a", userId: "user-a" });
    const adapterB = store.adapterFor({ orgId: "org-b", userId: "user-b" });
    const adapterExpired = store.adapterFor({ orgId: "org-expired", userId: "user-e" });

    const resA = await reserveFeatureQuotaCore(adapterA, {
      featureKey: "ai.risk_generation_monthly",
      idempotencyKey: "org-a-req-0001",
    });
    expect(resA.ok).toBe(true);

    // Org B, Org A'nın rezervasyonunu iade veya commit edemez
    if (resA.ok) {
      const crossOrgRefund = await adapterB.refund({
        reservationId: resA.lease.reservationId,
        failureReason: "malicious",
      });
      expect((crossOrgRefund.data as { refunded?: boolean; reason?: string })?.refunded).toBe(false);
      expect((crossOrgRefund.data as { reason?: string })?.reason).toBe("forbidden");
      expect(store.getUsage("org-a", "ai.risk_generation_monthly")).toBe(1);
    }

    // Org A dolsa da Org B kendi kotasını bağımsız kullanır
    const resB = await reserveFeatureQuotaCore(adapterB, {
      featureKey: "ai.risk_generation_monthly",
      idempotencyKey: "org-b-req-0001",
    });
    expect(resB.ok).toBe(true);

    // Süresi dolmuş abonelik reddedilir
    const resExpired = await reserveFeatureQuotaCore(adapterExpired, {
      featureKey: "ai.risk_generation_monthly",
      idempotencyKey: "expired-req-0001",
    });
    expect(resExpired).toEqual({
      ok: false,
      denial: expect.objectContaining({ status: 402, code: "subscription_expired" }),
    });
  });

  it("normalizeIdempotencyKey güvenli anahtarı korur, geçersiz girişte yeni UUID üretir", () => {
    expect(normalizeIdempotencyKey("req_2026-12-27:abc123")).toBe("req_2026-12-27:abc123");
    const generated = normalizeIdempotencyKey("bad key; drop table");
    expect(generated).toMatch(/^[0-9a-f-]{36}$/i);
  });
});

describe("Faz 2.2 — SQL Migration ve tüm AI Edge Function güvenlik sözleşmeleri", () => {
  const sql = readRepoFile(MIGRATION_22);

  it("migration sıralaması Faz 2.1 migration'larından sonra gelir ve veri silmez", () => {
    const migrations = readdirSync(resolve(process.cwd(), "supabase/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .sort();

    expect(migrations.indexOf("20261227003000_atomic_ai_quota_and_osgb_entitlements.sql")).toBeGreaterThan(
      migrations.indexOf("20261227002000_harden_osgb_archive_and_portal_storage_rls.sql"),
    );
    expect(sql).not.toMatch(/\b(?:delete\s+from|truncate\s+table|drop\s+table)\b/i);
  });

  it("yetkisiz doğrudan kota/abonelik/demo yazımlarını ve iç org RPC'lerini engeller", () => {
    expect(sql).toContain("revoke insert, update, delete on table public.feature_usage from public, anon, authenticated;");
    expect(sql).toContain("revoke insert, update, delete on table public.ai_quota_reservations from authenticated;");
    expect(sql).toContain("revoke insert, update, delete on table public.organization_subscriptions from public, anon, authenticated;");
    expect(sql).toContain('drop policy if exists "Users can insert own demo subscriptions" on public.user_demo_subscriptions;');
    expect(sql).toContain("revoke all on function public.increment_feature_usage_for_org(uuid, text, integer, bigint) from public, anon, authenticated;");
    expect(sql).toContain("revoke all on function public.check_feature_access_for_org(uuid, text) from public, anon, authenticated;");
  });

  it("OSGB abonelik ve demo erişimini DB RLS seviyesinde zorunlu kılar ve süre dolumunu kontrol eder", () => {
    expect(sql).toContain("create or replace function public.has_active_osgb_access(_organization_id uuid)");
    expect(sql).toContain("public.is_active_workspace_member(_organization_id)");
    expect(sql).toContain("and public.has_active_osgb_access(_organization_id)");
    expect(sql).toContain("v_sub.trial_ends_at <= now()");
    expect(sql).toContain("v_sub.ends_at <= now()");
    expect(sql).toContain("v_sub.current_period_end <= now()");
    expect(sql).toContain("uds.ends_at > now()");
  });

  it("atomik rezervasyon, commit ve refund RPC'leri advisory lock ve FOR UPDATE kullanır", () => {
    expect(sql).toContain("create or replace function public.reserve_my_feature_quota(");
    expect(sql).toContain("create or replace function public.commit_my_feature_quota(");
    expect(sql).toContain("create or replace function public.refund_my_feature_quota(");
    expect(sql).toContain("pg_advisory_xact_lock(");
    expect(sql).toContain("for update;");
  });

  it("tüm AI Edge Function'ları atomik rezervasyon ve başarısız çağrıda iade yaşam döngüsüne bağlıdır", () => {
    const sharedFeatureLimits = readRepoFile("supabase/functions/_shared/feature_limits.ts");
    expect(sharedFeatureLimits).toContain("reserve_my_feature_quota");
    expect(sharedFeatureLimits).toContain("commit_my_feature_quota");
    expect(sharedFeatureLimits).toContain("refund_my_feature_quota");
    expect(sharedFeatureLimits).not.toContain("check_my_feature_access");

    for (const fnName of manifest.ai) {
      const source = readRepoFile(`supabase/functions/${fnName}/index.ts`);
      expect(source, fnName).toContain("consumeFeatureOrRespond");
      expect(source, fnName).toContain("onLease");
      const hasLifecycleFinalizer =
        source.includes("finalizeFeatureQuota") || (source.includes("quotaLease?.commit") && source.includes("quotaLease?.refund"));
      expect(hasLifecycleFinalizer, `${fnName} commit/refund yaşam döngüsüne sahip olmalı`).toBe(true);
    }
  });
});
