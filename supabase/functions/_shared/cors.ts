import {
  buildCorsHeaders,
  isAllowedCorsOrigin,
  type CorsEnvConfig,
} from "./cors_core.ts";

let activeRequest: Request | null = null;

export function bindCorsRequest(req: Request) {
  activeRequest = req;
}

function readRuntimeCorsConfig(): CorsEnvConfig {
  return {
    publicAppUrl: Deno.env.get("PUBLIC_APP_URL"),
    siteUrl: Deno.env.get("SITE_URL"),
    extraAllowedOrigins: Deno.env.get("CORS_ALLOWED_ORIGINS"),
    allowedExtensionIds: Deno.env.get("CORS_ALLOWED_EXTENSION_IDS"),
    allowLocalhost: Deno.env.get("CORS_ALLOW_LOCALHOST"),
    appEnv: Deno.env.get("APP_ENV") ?? Deno.env.get("DENO_ENV"),
  };
}

function resolveOrigin(originOrRequest?: Request | string | null): string | null {
  if (typeof originOrRequest === "string") return originOrRequest;
  if (originOrRequest instanceof Request) return originOrRequest.headers.get("origin");
  return activeRequest?.headers.get("origin") ?? null;
}

export function isOriginAllowed(origin: string | null): boolean {
  return isAllowedCorsOrigin(origin, readRuntimeCorsConfig());
}

export function getCorsHeaders(
  originOrRequest: Request | string | null = null,
): Record<string, string> {
  return buildCorsHeaders(resolveOrigin(originOrRequest), readRuntimeCorsConfig());
}

/** @deprecated Use getCorsHeaders(req) or handleCorsPreflight(req) instead. */
export const corsHeaders: Record<string, string> = getCorsHeaders("https://www.isgvizyon.com");

export function handleCorsPreflight(req: Request): Response | null {
  if (req.method !== "OPTIONS") return null;

  const origin = req.headers.get("origin");
  if (origin && !isOriginAllowed(origin)) {
    return new Response(
      JSON.stringify({
        success: false,
        error: {
          code: "origin_not_allowed",
          message: "Bu origin için CORS erişimine izin verilmiyor.",
        },
      }),
      {
        status: 403,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Vary": "Origin",
        },
      },
    );
  }

  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(origin),
  });
}

export function jsonResponse(
  status: number,
  payload: unknown,
  reqOrOrigin?: Request | string | null,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...getCorsHeaders(reqOrOrigin ?? null),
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
