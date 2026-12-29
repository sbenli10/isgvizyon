import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import {
  clearSupabaseIncident,
  isEdgeFunctionUrl,
  isPlatformCriticalUrl,
  isSupabaseNetworkFailure,
  isSupabaseServiceError,
  isSupabaseUrl,
  reportSupabaseIncident,
} from "@/lib/supabaseServiceHealth";
import { isAbortError } from "@/lib/httpErrors";
import { isIdempotentMethod, retryIdempotent } from "@/lib/safeRetry";
import { redirectToSignInForExpiredSession, singleFlightRefresh } from "@/lib/sessionRefresh";
import { createRequestId, structuredLog } from "@/lib/structuredLog";
import { Sentry } from "@/lib/sentry";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing Supabase environment variables");
}

const nativeFetch = (...args: Parameters<typeof fetch>) => fetch(...args);

function resolveRequestUrl(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function resolveMethod(input: RequestInfo | URL, init?: RequestInit) {
  if (init?.method) return init.method.toUpperCase();
  if (typeof Request !== "undefined" && input instanceof Request) return input.method.toUpperCase();
  return "GET";
}

function isAuthRefreshUrl(url: string) {
  return url.includes("/auth/v1/token");
}

function timeoutForUrl(url: string) {
  if (url.includes("/functions/v1/")) return 90_000;
  if (url.includes("/auth/v1/")) return 20_000;
  return 25_000;
}

function withTimeout(init: RequestInit | undefined, url: string): RequestInit {
  if (init?.signal) return init;
  if (typeof AbortSignal === "undefined" || typeof AbortSignal.timeout !== "function") {
    return init ?? {};
  }
  return {
    ...(init ?? {}),
    signal: AbortSignal.timeout(timeoutForUrl(url)),
  };
}

async function refreshSessionSingleFlight() {
  return singleFlightRefresh(async () => {
    const { data, error } = await supabase.auth.refreshSession();
    return Boolean(data.session) && !error;
  });
}

async function withFreshAuthorization(input: RequestInfo | URL, init?: RequestInit): Promise<[RequestInfo | URL, RequestInit | undefined]> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return [input, init];

  const headers = new Headers(
    init?.headers || (typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined),
  );
  headers.set("Authorization", `Bearer ${token}`);
  return [input, { ...(init ?? {}), headers }];
}

const instrumentedSupabaseFetch: typeof fetch = async (input, init) => {
  const requestUrl = resolveRequestUrl(input);
  const method = resolveMethod(input, init);
  const requestId = createRequestId();
  const isSupabaseRequest = isSupabaseUrl(requestUrl);
  const execute = () => nativeFetch(input, isSupabaseRequest ? withTimeout(init, requestUrl) : init);

  try {
    const response = isSupabaseRequest && isIdempotentMethod(method)
      ? await retryIdempotent(execute, { method, retries: 2, signal: init?.signal ?? undefined })
      : await execute();

    if (isSupabaseRequest) {
      if (isSupabaseServiceError(response.status) && isPlatformCriticalUrl(requestUrl)) {
        reportSupabaseIncident({
          source: requestUrl,
          statusCode: response.status,
          description: `Veri servisi ${response.status} hata kodu ile yanıt verdi.`,
        });
        structuredLog("error", "supabase_platform_error", {
          requestId,
          status: response.status,
          method,
          route: typeof window !== "undefined" ? window.location.pathname : "",
        });
      } else if (isSupabaseServiceError(response.status) && isEdgeFunctionUrl(requestUrl)) {
        const functionPath = (requestUrl.split("/functions/v1/")[1] || "").split("?")[0];
        structuredLog("error", "edge_function_http_error", {
          requestId,
          status: response.status,
          method,
          functionPath,
        });
        Sentry.addBreadcrumb({
          category: "edge-function",
          level: "error",
          message: `Edge function ${functionPath} returned HTTP ${response.status}`,
          data: { requestId, status: response.status, method, functionPath },
        });
      } else if (response.ok || [400, 401, 403, 404, 406, 409, 422, 429].includes(response.status)) {
        if (isPlatformCriticalUrl(requestUrl) && response.ok) {
          clearSupabaseIncident();
        }
      }

      if (
        response.status === 401 &&
        !isAuthRefreshUrl(requestUrl) &&
        !requestUrl.includes("/auth/v1/logout")
      ) {
        const refreshed = await refreshSessionSingleFlight();
        if (!refreshed) {
          redirectToSignInForExpiredSession();
          return response;
        }
        if (isIdempotentMethod(method)) {
          const [nextInput, nextInit] = await withFreshAuthorization(input, init);
          return nativeFetch(nextInput, withTimeout(nextInit, requestUrl));
        }
      }
    }

    return response;
  } catch (error) {
    if (isAbortError(error)) {
      structuredLog("warn", "request_aborted", { requestId, method });
      throw error;
    }

    if (isSupabaseRequest && isSupabaseNetworkFailure(error) && isPlatformCriticalUrl(requestUrl)) {
      reportSupabaseIncident({
        source: requestUrl,
        description: "Veri bağlantısı ağ seviyesinde yanıt vermedi.",
      });
      structuredLog("error", "supabase_network_failure", {
        requestId,
        method,
        route: typeof window !== "undefined" ? window.location.pathname : "",
      });
    }
    throw error;
  }
};

const clientOptions = {
  global: {
    fetch: instrumentedSupabaseFetch,
  },
};

export const createClient = () => {
  return createSupabaseClient(supabaseUrl, supabaseAnonKey, clientOptions);
};

export const supabase = createSupabaseClient(supabaseUrl, supabaseAnonKey, clientOptions);
