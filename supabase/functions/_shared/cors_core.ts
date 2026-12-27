export const DEFAULT_PRODUCTION_ORIGINS = [
  "https://isgvizyon.com",
  "https://www.isgvizyon.com",
] as const;

export const DEFAULT_ALLOWED_EXTENSION_IDS = [
  "ombgdbjkinmfbkpenjihlakgdppkcdbj",
] as const;

export const CORS_ALLOW_HEADERS =
  "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-cron-secret, stripe-signature, x-idempotency-key";

export const CORS_ALLOW_METHODS = "GET, POST, OPTIONS";

export type CorsEnvConfig = {
  publicAppUrl?: string | null;
  siteUrl?: string | null;
  extraAllowedOrigins?: string | null;
  allowedExtensionIds?: string | null;
  allowLocalhost?: string | null;
  appEnv?: string | null;
};

const LOCALHOST_ORIGIN_REGEX = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/;
const EXTENSION_ID_REGEX = /^[a-p]{32}$/;

function parseValidOrigin(raw?: string | null): string | null {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function shouldAllowLocalhostOrigins(config: CorsEnvConfig): boolean {
  const explicit = String(config.allowLocalhost ?? "").trim().toLowerCase();
  if (explicit === "true" || explicit === "1") return true;
  if (explicit === "false" || explicit === "0") return false;

  const appEnv = String(config.appEnv ?? "").trim().toLowerCase();
  if (appEnv === "production" || appEnv === "prod") return false;

  const publicOrigin = parseValidOrigin(config.publicAppUrl);
  const siteOrigin = parseValidOrigin(config.siteUrl);
  if (
    (publicOrigin && LOCALHOST_ORIGIN_REGEX.test(publicOrigin)) ||
    (siteOrigin && LOCALHOST_ORIGIN_REGEX.test(siteOrigin))
  ) {
    return true;
  }

  return false;
}

export function resolveAllowedOrigins(config: CorsEnvConfig): {
  webOrigins: Set<string>;
  extensionOrigins: Set<string>;
  allowLocalhost: boolean;
} {
  const webOrigins = new Set<string>(DEFAULT_PRODUCTION_ORIGINS);

  for (const candidate of [config.publicAppUrl, config.siteUrl]) {
    const origin = parseValidOrigin(candidate);
    if (origin && origin.startsWith("https://")) {
      webOrigins.add(origin);
    }
  }

  for (const entry of String(config.extraAllowedOrigins ?? "").split(",")) {
    const origin = parseValidOrigin(entry);
    if (origin && origin.startsWith("https://")) {
      webOrigins.add(origin);
    }
  }

  const extensionOrigins = new Set<string>(
    DEFAULT_ALLOWED_EXTENSION_IDS.map((id) => `chrome-extension://${id}`),
  );

  for (const entry of String(config.allowedExtensionIds ?? "").split(",")) {
    const normalized = entry.trim().toLowerCase();
    if (EXTENSION_ID_REGEX.test(normalized)) {
      extensionOrigins.add(`chrome-extension://${normalized}`);
    }
  }

  return {
    webOrigins,
    extensionOrigins,
    allowLocalhost: shouldAllowLocalhostOrigins(config),
  };
}

export function isAllowedCorsOrigin(
  origin: string | null | undefined,
  config: CorsEnvConfig,
): boolean {
  const trimmed = String(origin ?? "").trim();
  if (!trimmed || trimmed === "null" || trimmed === "*") return false;

  const { webOrigins, extensionOrigins, allowLocalhost } = resolveAllowedOrigins(config);

  if (webOrigins.has(trimmed)) return true;
  if (extensionOrigins.has(trimmed)) return true;
  if (allowLocalhost && LOCALHOST_ORIGIN_REGEX.test(trimmed)) return true;

  return false;
}

export function buildCorsHeaders(
  origin: string | null | undefined,
  config: CorsEnvConfig,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": CORS_ALLOW_HEADERS,
    "Access-Control-Allow-Methods": CORS_ALLOW_METHODS,
    "Vary": "Origin",
  };

  const trimmed = String(origin ?? "").trim();
  if (trimmed && isAllowedCorsOrigin(trimmed, config)) {
    headers["Access-Control-Allow-Origin"] = trimmed;
  }

  return headers;
}
