import { supabase } from "@/integrations/supabase/client";
import { runWithIdempotentRetry } from "@/lib/ai/idempotency";
import { isAbortError } from "@/lib/httpErrors";

interface EdgeFunctionFailure {
  success?: false;
  error?: {
    code?: string;
    message?: string;
    details?: string;
  };
}

export interface InvokeEdgeFunctionOptions {
  idempotencyKey?: string | null;
  maxRetries?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

const DEFAULT_EDGE_TIMEOUT_MS = 90_000;

function withInvokeTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new DOMException("İstek iptal edildi.", "AbortError"));
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = (cb: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      cb();
    };

    const onAbort = () => {
      finish(() => reject(signal?.reason ?? new DOMException("İstek iptal edildi.", "AbortError")));
    };

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            finish(() =>
              reject(
                Object.assign(new Error("Sunucu yanıt süresi aşıldı."), {
                  status: 408,
                  code: "EDGE_TIMEOUT",
                }),
              ),
            );
          }, timeoutMs)
        : null;

    signal?.addEventListener("abort", onAbort, { once: true });

    promise.then(
      (value) => finish(() => resolve(value)),
      (err) => finish(() => reject(err)),
    );
  });
}

export async function invokeEdgeFunction<TResponse, TBody extends object = Record<string, unknown>>(
  name: string,
  body: TBody,
  options?: InvokeEdgeFunctionOptions,
): Promise<TResponse> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_EDGE_TIMEOUT_MS;

  const { result } = await runWithIdempotentRetry(
    name,
    async (idempotencyKey) => {
      if (options?.signal?.aborted) {
        throw options.signal.reason ?? new DOMException("İstek iptal edildi.", "AbortError");
      }

      const { data, error } = await withInvokeTimeout(
        supabase.functions.invoke(name, {
          body,
          headers: {
            "x-idempotency-key": idempotencyKey,
          },
        }),
        timeoutMs,
        options?.signal,
      );

      if (error) {
        if (isAbortError(error)) {
          throw error;
        }
        const rawStatus =
          (error as { status?: number; context?: { status?: number } }).status ??
          (error as { context?: { status?: number } }).context?.status;
        throw Object.assign(new Error(error.message || "Sunucu isteği tamamlanamadı."), {
          status: typeof rawStatus === "number" ? rawStatus : undefined,
        });
      }

      if (data === null || data === undefined) {
        throw new Error("Sunucudan boş yanıt alındı.");
      }

      if (typeof data !== "object") {
        throw new Error("Sunucudan geçersiz yanıt alındı.");
      }

      const payload = data as TResponse & EdgeFunctionFailure;

      if (payload.success === false) {
        const code = payload.error?.code ? `[${payload.error.code}] ` : "";
        const details = payload.error?.details ? ` ${payload.error.details}` : "";
        throw Object.assign(
          new Error(`${code}${payload.error?.message || "Sunucu tarafı AI isteği başarısız oldu."}${details}`.trim()),
          { code: payload.error?.code },
        );
      }

      return payload as TResponse;
    },
    {
      idempotencyKey: options?.idempotencyKey,
      maxRetries: options?.maxRetries ?? 0,
    },
  );

  return result;
}
