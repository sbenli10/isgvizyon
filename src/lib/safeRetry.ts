import { isAbortError, isRetryableStatus } from "@/lib/httpErrors";

export type RetryOptions = {
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  method?: string;
  signal?: AbortSignal;
};

const IDEMPOTENT_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isIdempotentMethod(method?: string | null) {
  return IDEMPOTENT_METHODS.has(String(method || "GET").toUpperCase());
}

export function computeBackoffDelay(attempt: number, baseDelayMs = 300, maxDelayMs = 4000) {
  const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
  const jitter = Math.floor(Math.random() * Math.max(50, exponential * 0.3));
  return exponential + jitter;
}

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function shouldRetryRead(error: unknown, status?: number | null) {
  if (isAbortError(error)) return false;
  if (isRetryableStatus(status)) return true;
  const text = String((error as { message?: string })?.message || error || "").toLowerCase();
  return (
    text.includes("failed to fetch") ||
    text.includes("networkerror") ||
    text.includes("timeout") ||
    text.includes("load failed")
  );
}

export async function retryIdempotent<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const method = options.method || "GET";
  if (!isIdempotentMethod(method)) {
    return operation();
  }

  const retries = options.retries ?? 3;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const result = await operation();
      const status = Number((result as { status?: number })?.status);
      if (attempt < retries && isRetryableStatus(status)) {
        await wait(computeBackoffDelay(attempt, options.baseDelayMs, options.maxDelayMs), options.signal);
        continue;
      }
      return result;
    } catch (error) {
      lastError = error;
      if (attempt >= retries || !shouldRetryRead(error)) {
        throw error;
      }
      await wait(computeBackoffDelay(attempt, options.baseDelayMs, options.maxDelayMs), options.signal);
    }
  }

  throw lastError;
}
