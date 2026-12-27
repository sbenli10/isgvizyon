export type QuotaReservationRow = {
  allowed?: boolean;
  reason?: string | null;
  reservation_id?: string | null;
  status?: "reserved" | "committed" | "refunded" | string | null;
  replayed?: boolean;
  org_id?: string | null;
  plan_code?: string | null;
  period_key?: string | null;
  usage_count?: number;
  limit_value?: number | null;
};

export type QuotaCommitResult = {
  committed?: boolean;
  already_finalized?: boolean;
  status?: string | null;
  reason?: string | null;
};

export type QuotaRefundResult = {
  refunded?: boolean;
  already_refunded?: boolean;
  status?: string | null;
  reason?: string | null;
};

export type ProviderCostMetadata = {
  provider?: string;
  model?: string;
  httpStatus?: number;
  durationMs?: number;
  errorCode?: string;
  inputTokens?: number;
  outputTokens?: number;
  [key: string]: unknown;
};

export interface FeatureQuotaRpcAdapter {
  reserve(params: {
    featureKey: string;
    idempotencyKey: string;
    byCount: number;
    byValue: number;
    requestFingerprint?: string | null;
    leaseTtlSeconds?: number;
  }): Promise<{ data: QuotaReservationRow | QuotaReservationRow[] | null; error: unknown }>;
  commit(params: {
    reservationId: string;
    providerMetadata?: ProviderCostMetadata;
  }): Promise<{ data: QuotaCommitResult | QuotaCommitResult[] | null; error: unknown }>;
  refund(params: {
    reservationId: string;
    failureReason: string;
    providerMetadata?: ProviderCostMetadata;
  }): Promise<{ data: QuotaRefundResult | QuotaRefundResult[] | null; error: unknown }>;
}

export interface FeatureQuotaLease {
  readonly reservationId: string;
  readonly idempotencyKey: string;
  readonly featureKey: string;
  readonly replayed: boolean;
  readonly status: "reserved" | "committed" | "refunded";
  commit(providerMetadata?: ProviderCostMetadata): Promise<boolean>;
  refund(failureReason?: string, providerMetadata?: ProviderCostMetadata): Promise<boolean>;
}

export type QuotaDenial = {
  status: number;
  code: string;
  message: string;
};

const SAFE_IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9:._-]{8,128}$/;

export function normalizeIdempotencyKey(rawKey?: string | null): string {
  const trimmed = String(rawKey ?? "").trim();
  if (SAFE_IDEMPOTENCY_KEY_REGEX.test(trimmed)) {
    return trimmed;
  }
  return crypto.randomUUID();
}

function firstRow<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function mapQuotaDenial(reason?: string | null): QuotaDenial {
  switch (reason) {
    case "not_authenticated":
      return {
        status: 401,
        code: "not_authenticated",
        message: "Bu işlemi yapmak için oturum açmanız gerekir.",
      };
    case "organization_required":
      return {
        status: 403,
        code: "organization_required",
        message: "Bu özellik için aktif bir organizasyon çalışma alanı gerekir.",
      };
    case "subscription_expired":
      return {
        status: 402,
        code: "subscription_expired",
        message: "Abonelik veya deneme süreniz sona erdi. Devam etmek için paketinizi yenileyin.",
      };
    case "limit_reached":
      return {
        status: 402,
        code: "feature_limit_reached",
        message: "Bu paket için kullanım limitinize ulaştınız. Devam etmek için paketinizi yükseltin.",
      };
    case "in_flight":
      return {
        status: 409,
        code: "request_in_flight",
        message: "Aynı istek halen işleniyor. Lütfen işlemin tamamlanmasını bekleyin.",
      };
    case "already_committed":
      return {
        status: 409,
        code: "request_already_completed",
        message: "Bu istek anahtarı daha önce başarıyla tamamlandı.",
      };
    case "idempotency_payload_mismatch":
      return {
        status: 409,
        code: "idempotency_payload_mismatch",
        message: "Aynı istek anahtarı farklı içerikle tekrar kullanılamaz.",
      };
    case "already_refunded":
    case "idempotency_conflict":
      return {
        status: 409,
        code: "idempotency_conflict",
        message: "Bu istek anahtarı daha önce sonlandırıldı veya başka bir isteğe ait. Lütfen yeni bir istek başlatın.",
      };
    case "invalid_request":
      return {
        status: 400,
        code: "invalid_quota_request",
        message: "Geçersiz kota isteği.",
      };
    case "disabled":
    case "feature_not_found":
    default:
      return {
        status: 402,
        code: "feature_locked",
        message: "Bu özellik mevcut paketinizde açık değil. Devam etmek için paketinizi yükseltin.",
      };
  }
}

export async function reserveFeatureQuotaCore(
  adapter: FeatureQuotaRpcAdapter,
  input: {
    featureKey: string;
    idempotencyKey?: string | null;
    byCount?: number;
    byValue?: number;
    requestFingerprint?: string | null;
    leaseTtlSeconds?: number;
  },
): Promise<{ ok: true; lease: FeatureQuotaLease } | { ok: false; denial: QuotaDenial }> {
  const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
  const byCount = Math.max(1, Math.trunc(input.byCount ?? 1));
  const byValue = Math.max(0, Math.trunc(input.byValue ?? 0));

  const { data, error } = await adapter.reserve({
    featureKey: input.featureKey,
    idempotencyKey,
    byCount,
    byValue,
    requestFingerprint: input.requestFingerprint ?? null,
    leaseTtlSeconds: input.leaseTtlSeconds,
  });

  if (error) {
    return {
      ok: false,
      denial: {
        status: 503,
        code: "feature_check_failed",
        message: "Paket hakkınız doğrulanamadı. Lütfen tekrar deneyin.",
      },
    };
  }

  const row = firstRow(data);
  if (!row?.allowed || !row.reservation_id) {
    return {
      ok: false,
      denial: mapQuotaDenial(row?.reason),
    };
  }

  const reservationId = row.reservation_id;
  let state: "reserved" | "committed" | "refunded" =
    row.status === "committed" ? "committed" : row.status === "refunded" ? "refunded" : "reserved";
  let pendingFinalize: Promise<boolean> | null = null;

  const lease: FeatureQuotaLease = {
    reservationId,
    idempotencyKey,
    featureKey: input.featureKey,
    replayed: Boolean(row.replayed),
    get status() {
      return state;
    },
    async commit(providerMetadata?: ProviderCostMetadata): Promise<boolean> {
      if (state === "committed") return true;
      if (state === "refunded") return false;
      if (pendingFinalize) return pendingFinalize;

      pendingFinalize = (async () => {
        try {
          const result = await adapter.commit({ reservationId, providerMetadata });
          if (result.error) return false;
          const commitRow = firstRow(result.data);
          if (commitRow?.committed) {
            state = "committed";
            return true;
          }
          if (commitRow?.status === "refunded") {
            state = "refunded";
          }
          return false;
        } finally {
          pendingFinalize = null;
        }
      })();

      return pendingFinalize;
    },
    async refund(failureReason = "provider_failure", providerMetadata?: ProviderCostMetadata): Promise<boolean> {
      if (state === "refunded" || state === "committed") return false;
      if (pendingFinalize) return pendingFinalize;

      pendingFinalize = (async () => {
        try {
          const result = await adapter.refund({
            reservationId,
            failureReason: String(failureReason || "provider_failure").slice(0, 500),
            providerMetadata,
          });
          if (result.error) return false;
          const refundRow = firstRow(result.data);
          if (refundRow?.refunded || refundRow?.already_refunded || refundRow?.status === "refunded") {
            state = "refunded";
            return Boolean(refundRow?.refunded);
          }
          if (refundRow?.status === "committed") {
            state = "committed";
          }
          return false;
        } finally {
          pendingFinalize = null;
        }
      })();

      return pendingFinalize;
    },
  };

  return { ok: true, lease };
}

export async function executeWithReservedQuotaCore<TResult>(
  adapter: FeatureQuotaRpcAdapter,
  input: {
    featureKey: string;
    idempotencyKey?: string | null;
    byCount?: number;
    byValue?: number;
  },
  executor: (lease: FeatureQuotaLease) => Promise<{
    ok: boolean;
    result: TResult;
    failureReason?: string;
    providerMetadata?: ProviderCostMetadata;
  }>,
): Promise<
  | { denied: true; denial: QuotaDenial }
  | { denied: false; ok: boolean; result: TResult; lease: FeatureQuotaLease; refunded: boolean }
> {
  const reservation = await reserveFeatureQuotaCore(adapter, input);
  if (reservation.ok === false && "denial" in reservation) {
    return { denied: true, denial: reservation.denial };
  }
  if (!("lease" in reservation)) {
    throw new Error("Unexpected reservation result");
  }

  const { lease } = reservation;
  const startedAt = Date.now();

  try {
    const execution = await executor(lease);
    const metadata: ProviderCostMetadata = {
      durationMs: Date.now() - startedAt,
      ...execution.providerMetadata,
    };

    if (execution.ok) {
      await lease.commit(metadata);
      return { denied: false, ok: true, result: execution.result, lease, refunded: false };
    }

    const refunded = await lease.refund(execution.failureReason || "downstream_error", metadata);
    return { denied: false, ok: false, result: execution.result, lease, refunded };
  } catch (error) {
    const failureReason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    await lease.refund(failureReason, {
      durationMs: Date.now() - startedAt,
      errorCode: error instanceof Error ? error.name : "unexpected_error",
    });
    throw error;
  }
}
