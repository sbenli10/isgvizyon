const SAFE_ACTION_SLUG = /[^a-z0-9_-]+/gi;

export function createAiIdempotencyKey(actionName: string): string {
  const slug = String(actionName || "ai")
    .trim()
    .toLowerCase()
    .replace(SAFE_ACTION_SLUG, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "ai";

  const randomPart =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

  return `ai_${slug}_${randomPart}`;
}

export function buildAiIdempotencyHeaders(
  actionName: string,
  existingKey?: string | null,
): { idempotencyKey: string; headers: Record<string, string> } {
  const idempotencyKey =
    existingKey && /^[A-Za-z0-9:._-]{8,128}$/.test(existingKey.trim())
      ? existingKey.trim()
      : createAiIdempotencyKey(actionName);

  return {
    idempotencyKey,
    headers: {
      "x-idempotency-key": idempotencyKey,
    },
  };
}

export function isRetryableTransportError(error: unknown): boolean {
  if (!error) return false;

  const status =
    typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: unknown }).status)
      : NaN;

  if (Number.isFinite(status)) {
    return status === 502 || status === 503 || status === 504 || status === 408;
  }

  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (
    message.includes("400") ||
    message.includes("401") ||
    message.includes("402") ||
    message.includes("403") ||
    message.includes("409") ||
    message.includes("limit") ||
    message.includes("idempotency") ||
    message.includes("request_in_flight")
  ) {
    return false;
  }

  return (
    message.includes("failed to send a request") ||
    message.includes("failed to fetch") ||
    message.includes("networkerror") ||
    message.includes("network request failed") ||
    message.includes("timed out") ||
    message.includes("timeout") ||
    message.includes("502") ||
    message.includes("503") ||
    message.includes("504")
  );
}

export async function runWithIdempotentRetry<T>(
  actionName: string,
  executor: (idempotencyKey: string, attempt: number) => Promise<T>,
  options?: {
    idempotencyKey?: string | null;
    maxRetries?: number;
    retryDelayMs?: number;
  },
): Promise<{ result: T; idempotencyKey: string; attempts: number }> {
  const { idempotencyKey } = buildAiIdempotencyHeaders(actionName, options?.idempotencyKey);
  const maxRetries = Math.min(Math.max(options?.maxRetries ?? 1, 0), 2);
  const retryDelayMs = Math.max(options?.retryDelayMs ?? 400, 0);

  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      const result = await executor(idempotencyKey, attempt);
      return { result, idempotencyKey, attempts: attempt };
    } catch (error) {
      if (attempt > maxRetries || !isRetryableTransportError(error)) {
        throw error;
      }
      if (retryDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
      }
    }
  }
}
