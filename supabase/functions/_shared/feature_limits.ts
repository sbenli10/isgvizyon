import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { getCorsHeaders } from "./cors.ts";
import {
  reserveFeatureQuotaCore,
  type FeatureQuotaLease,
  type FeatureQuotaRpcAdapter,
  type ProviderCostMetadata,
} from "./feature_limits_core.ts";

export type { FeatureQuotaLease, ProviderCostMetadata };

export type ConsumeFeatureOptions = {
  idempotencyKey?: string | null;
  onLease?: (lease: FeatureQuotaLease) => void;
};

function createAuthedClient(req: Request) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

  if (!supabaseUrl || !anonKey) {
    throw new Error("Veri servisi yapılandırması eksik.");
  }

  return createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      headers: {
        Authorization: req.headers.get("Authorization") ?? "",
      },
    },
  });
}

function createRpcAdapter(req: Request): FeatureQuotaRpcAdapter {
  const client = createAuthedClient(req);

  return {
    async reserve({ featureKey, idempotencyKey, byCount, byValue, requestFingerprint, leaseTtlSeconds }) {
      const { data, error } = await client.rpc("reserve_my_feature_quota", {
        p_feature_key: featureKey,
        p_idempotency_key: idempotencyKey,
        p_by_count: byCount,
        p_by_value: byValue,
        p_request_fingerprint: requestFingerprint ?? null,
        p_lease_ttl_seconds: leaseTtlSeconds ?? 900,
      });
      return { data, error };
    },
    async commit({ reservationId, providerMetadata }) {
      const { data, error } = await client.rpc("commit_my_feature_quota", {
        p_reservation_id: reservationId,
        p_provider_metadata: providerMetadata ?? {},
      });
      return { data, error };
    },
    async refund({ reservationId, failureReason, providerMetadata }) {
      const { data, error } = await client.rpc("refund_my_feature_quota", {
        p_reservation_id: reservationId,
        p_failure_reason: failureReason,
        p_provider_metadata: providerMetadata ?? {},
      });
      return { data, error };
    },
  };
}

function quotaErrorResponse(req: Request, status: number, code: string, message: string) {
  return new Response(
    JSON.stringify({
      success: false,
      error: {
        code,
        message,
      },
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...getCorsHeaders(req.headers.get("origin")),
      },
    },
  );
}

async function computeRequestFingerprint(req: Request): Promise<string | null> {
  try {
    const rawBytes = new Uint8Array(await req.clone().arrayBuffer());
    const digest = await crypto.subtle.digest("SHA-256", rawBytes);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

/**
 * Tek atomik DB RPC (reserve_my_feature_quota) ile kota kontrolü + rezervasyonu yapar.
 * Başarılı olursa isteğe bağlı `options.onLease` üzerinden `commit()` / `refund()` yaşam döngüsü döner.
 */
export async function consumeFeatureOrRespond(
  req: Request,
  featureKey: string,
  byCount = 1,
  byValue = 0,
  options?: ConsumeFeatureOptions,
): Promise<Response | null> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+/i.test(authHeader.trim())) {
    return quotaErrorResponse(
      req,
      401,
      "not_authenticated",
      "Bu işlemi yapmak için oturum açmanız gerekir.",
    );
  }

  const idempotencyKey = options?.idempotencyKey ?? req.headers.get("x-idempotency-key");
  const requestFingerprint = await computeRequestFingerprint(req);
  const adapter = createRpcAdapter(req);
  const result = await reserveFeatureQuotaCore(adapter, {
    featureKey,
    idempotencyKey,
    byCount,
    byValue,
    requestFingerprint,
  });

  if (!result.ok) {
    return quotaErrorResponse(
      req,
      result.denial.status,
      result.denial.code,
      result.denial.message,
    );
  }

  options?.onLease?.(result.lease);
  return null;
}

export async function finalizeFeatureQuota(
  lease: FeatureQuotaLease | null,
  executor: () => Promise<Response>,
): Promise<Response> {
  if (!lease) {
    return executor();
  }

  const startedAt = Date.now();
  try {
    const response = await executor();
    const metadata: ProviderCostMetadata = {
      httpStatus: response.status,
      durationMs: Date.now() - startedAt,
    };

    if (response.ok) {
      await lease.commit(metadata);
    } else {
      await lease.refund(`http_${response.status}`, metadata);
    }

    return response;
  } catch (error) {
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    await lease.refund(reason, {
      durationMs: Date.now() - startedAt,
      errorCode: error instanceof Error ? error.name : "unexpected_error",
    });
    throw error;
  }
}

export async function runWithFeatureQuota(
  req: Request,
  featureKey: string,
  executor: (lease: FeatureQuotaLease) => Promise<Response>,
  options?: { byCount?: number; byValue?: number; idempotencyKey?: string | null },
): Promise<Response> {
  let lease: FeatureQuotaLease | null = null;
  const limitResponse = await consumeFeatureOrRespond(
    req,
    featureKey,
    options?.byCount ?? 1,
    options?.byValue ?? 0,
    {
      idempotencyKey: options?.idempotencyKey,
      onLease: (reserved) => {
        lease = reserved;
      },
    },
  );

  if (limitResponse) return limitResponse;
  const activeLease = lease as FeatureQuotaLease | null;
  if (!activeLease) {
    return quotaErrorResponse(req, 503, "feature_check_failed", "Kota rezervasyonu alınamadı.");
  }

  const startedAt = Date.now();
  try {
    const response = await executor(activeLease);
    const metadata: ProviderCostMetadata = {
      httpStatus: response.status,
      durationMs: Date.now() - startedAt,
    };

    if (response.ok) {
      await activeLease.commit(metadata);
    } else {
      await activeLease.refund(`http_${response.status}`, metadata);
    }

    return response;
  } catch (error) {
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    await activeLease.refund(reason, {
      durationMs: Date.now() - startedAt,
      errorCode: error instanceof Error ? error.name : "unexpected_error",
    });
    throw error;
  }
}
