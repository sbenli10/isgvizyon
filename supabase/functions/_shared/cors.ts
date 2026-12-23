const configuredOrigins = [
  "https://isgvizyon.com",
  "https://www.isgvizyon.com",
  "https://isgvizyon.vercel.app",
  Deno.env.get("PUBLIC_APP_URL"),
  Deno.env.get("SITE_URL"),
].filter((value): value is string => Boolean(value));

function isAllowedOrigin(origin: string) {
  if (configuredOrigins.includes(origin)) return true;
  if (/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)) return true;
  if (/^https:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) return true;
  return false;
}

let activeRequest: Request | null = null;

export function bindCorsRequest(req: Request) {
  activeRequest = req;
}

function resolveOrigin(originOrRequest: string | Request | null | undefined) {
  if (!originOrRequest) return activeRequest?.headers.get("origin") ?? null;
  if (typeof originOrRequest === "string") return originOrRequest;
  return originOrRequest.headers.get("origin");
}

export function getCorsHeaders(originOrRequest: string | Request | null = null) {
  const origin = resolveOrigin(originOrRequest);
  return {
    "Access-Control-Allow-Origin": origin && isAllowedOrigin(origin) ? origin : configuredOrigins[0] ?? "https://isgvizyon.com",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-cron-secret, stripe-signature",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
}

/** @deprecated Use getCorsHeaders(req) so responses stay origin-restricted. */
export const corsHeaders = getCorsHeaders("https://www.isgvizyon.com");

export function jsonResponse(status: number, payload: unknown, originOrRequest: string | Request | null = null) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...getCorsHeaders(originOrRequest),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export function clientSafeErrorPayload(
  error: unknown,
  fallback = "İşlem tamamlanamadı.",
  code = "internal_error",
) {
  console.error("[edge-function]", error);
  return {
    success: false,
    error: fallback,
    message: fallback,
    code,
  };
}

export function clientSafeErrorResponse(
  req: Request,
  error: unknown,
  status = 500,
  fallback = "İşlem tamamlanamadı.",
  code = "internal_error",
) {
  return jsonResponse(status, clientSafeErrorPayload(error, fallback, code), req);
}
