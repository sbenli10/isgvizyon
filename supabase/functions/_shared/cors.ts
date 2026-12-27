import {
  buildCorsHeaders,
  isAllowedCorsOrigin,
  type CorsEnvConfig,
} from "./cors_core.ts";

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

export function isOriginAllowed(origin: string | null): boolean {
  return isAllowedCorsOrigin(origin, readRuntimeCorsConfig());
}

export function getCorsHeaders(origin: string | null): Record<string, string> {
  return buildCorsHeaders(origin, readRuntimeCorsConfig());
}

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
  const origin =
    typeof reqOrOrigin === "string" || reqOrOrigin == null
      ? reqOrOrigin ?? null
      : reqOrOrigin.headers.get("origin");

  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...getCorsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}
