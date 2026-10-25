import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { getCorsHeaders } from "./cors.ts";
import { constantTimeEqual, evaluateOrganizationAccess, parseBearerToken, stableHash } from "./security-primitives.ts";

const DEFAULT_JSON_LIMIT = 1024 * 1024;
const DEFAULT_RATE_LIMIT = 60;
const DEFAULT_RATE_WINDOW_SECONDS = 60;

export type UserSecurityContext = {
  user: User;
  userClient: SupabaseClient;
  serviceClient: SupabaseClient;
  organizationId: string | null;
  role: string | null;
  isPlatformAdmin: boolean;
  memberships: Array<{ organization_id: string; role: string }>;
};

export type UserGuardOptions = {
  functionName: string;
  allowedMethods?: string[];
  contentTypes?: string[];
  maxBodyBytes?: number;
  rateLimit?: number;
  rateWindowSeconds?: number;
};

export class SecurityError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "SecurityError";
  }
}

function requiredEnv(name: string) {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new SecurityError(500, `${name} tanımlı değil.`, "server_misconfigured");
  return value;
}

export function createUserClient(req: Request) {
  return createClient(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_ANON_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
}

export function createServiceClient() {
  return createClient(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function securityJson(req: Request, status: number, message: string, code: string) {
  return new Response(JSON.stringify({ success: false, error: { message, code } }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...getCorsHeaders(req.headers.get("origin")) },
  });
}

export function securityErrorResponse(req: Request, error: unknown) {
  if (error instanceof SecurityError) return securityJson(req, error.status, error.message, error.code);
  console.error("edge security guard failed", error);
  return securityJson(req, 500, "Güvenlik doğrulaması tamamlanamadı.", "security_check_failed");
}

function extractBearerToken(req: Request) {
  const token = parseBearerToken(req.headers.get("Authorization"));
  if (!token) throw new SecurityError(401, "Geçerli bir oturum gerekli.", "unauthorized");
  return token;
}

async function assertRequestContract(req: Request, options: UserGuardOptions) {
  const methods = options.allowedMethods ?? ["POST"];
  if (!methods.includes(req.method)) {
    throw new SecurityError(405, "HTTP yöntemi desteklenmiyor.", "method_not_allowed");
  }

  if (["POST", "PUT", "PATCH"].includes(req.method)) {
    const allowed = options.contentTypes ?? ["application/json"];
    const contentType = (req.headers.get("content-type") ?? "").split(";", 1)[0].trim().toLowerCase();
    if (!allowed.includes(contentType)) {
      throw new SecurityError(415, "İstek içerik türü desteklenmiyor.", "unsupported_media_type");
    }

    const maxBytes = options.maxBodyBytes ?? DEFAULT_JSON_LIMIT;
    const declaredLength = Number(req.headers.get("content-length") ?? 0);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new SecurityError(413, "İstek boyutu izin verilen sınırı aşıyor.", "payload_too_large");
    }
    const actualLength = (await req.clone().arrayBuffer()).byteLength;
    if (actualLength > maxBytes) {
      throw new SecurityError(413, "İstek boyutu izin verilen sınırı aşıyor.", "payload_too_large");
    }
  }
}

async function consumeRateLimit(
  serviceClient: SupabaseClient,
  functionName: string,
  actorKey: string,
  limit: number,
  windowSeconds: number,
) {
  const { data, error } = await serviceClient.rpc("consume_edge_function_rate_limit", {
    p_function_name: functionName,
    p_actor_key: actorKey,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new SecurityError(503, "İstek sınırı doğrulanamadı.", "rate_limit_unavailable");
  if (data !== true) throw new SecurityError(429, "Çok fazla istek gönderdiniz. Lütfen daha sonra tekrar deneyin.", "rate_limited");
}

export async function requireUserSecurity(req: Request, options: UserGuardOptions): Promise<UserSecurityContext> {
  await assertRequestContract(req, options);
  const token = extractBearerToken(req);
  const userClient = createUserClient(req);
  const serviceClient = createServiceClient();
  const { data, error } = await userClient.auth.getUser(token);
  if (error || !data.user) throw new SecurityError(401, "Oturum geçersiz veya süresi dolmuş.", "unauthorized");

  const { data: profile, error: profileError } = await serviceClient
    .from("profiles")
    .select("organization_id, role, is_platform_admin")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError) throw new SecurityError(503, "Kullanıcı yetkileri doğrulanamadı.", "profile_lookup_failed");

  const { data: memberships, error: membershipsError } = await serviceClient
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", data.user.id)
    .eq("status", "active");
  if (membershipsError) {
    throw new SecurityError(503, "Organizasyon üyelikleri doğrulanamadı.", "membership_lookup_failed");
  }

  await consumeRateLimit(
    serviceClient,
    options.functionName,
    `user:${data.user.id}`,
    options.rateLimit ?? DEFAULT_RATE_LIMIT,
    options.rateWindowSeconds ?? DEFAULT_RATE_WINDOW_SECONDS,
  );

  return {
    user: data.user,
    userClient,
    serviceClient,
    organizationId: profile?.organization_id ?? null,
    role: profile?.role ?? null,
    isPlatformAdmin: profile?.is_platform_admin === true,
    memberships: memberships ?? [],
  };
}

export function requireOrganizationAccess(
  context: UserSecurityContext,
  requestedOrganizationId?: unknown,
  allowedRoles?: string[],
) {
  const decision = evaluateOrganizationAccess(context, requestedOrganizationId, allowedRoles);
  if (decision.allowed) return decision.organizationId;
  if (decision.code === "organization_required") {
    throw new SecurityError(403, "Hesabınız bir organizasyona bağlı değil.", decision.code);
  }
  if (decision.code === "cross_organization_access") {
    throw new SecurityError(403, "Bu organizasyona erişim yetkiniz yok.", decision.code);
  }
  throw new SecurityError(403, "Bu işlem için organizasyon yetkiniz yetersiz.", decision.code);
}

export function requirePlatformAdmin(context: UserSecurityContext) {
  if (!context.isPlatformAdmin) {
    throw new SecurityError(403, "Bu işlem yalnızca platform yöneticileri tarafından yapılabilir.", "platform_admin_required");
  }
}

export async function requireCronSecurity(
  req: Request,
  functionName: string,
  secretEnvName: string,
  options: { maxBodyBytes?: number; rateLimit?: number; rateWindowSeconds?: number } = {},
) {
  await assertRequestContract(req, {
    functionName,
    allowedMethods: ["POST"],
    contentTypes: ["application/json"],
    maxBodyBytes: options.maxBodyBytes ?? 64 * 1024,
  });
  const expected = requiredEnv(secretEnvName);
  const received = req.headers.get("x-cron-secret") ?? "";
  if (!received || !(await constantTimeEqual(received, expected))) {
    throw new SecurityError(401, "Cron doğrulaması başarısız.", "invalid_cron_secret");
  }
  const serviceClient = createServiceClient();
  await consumeRateLimit(
    serviceClient,
    functionName,
    `cron:${functionName}`,
    options.rateLimit ?? 10,
    options.rateWindowSeconds ?? 60,
  );
  return serviceClient;
}

export async function requirePublicRequestSecurity(
  req: Request,
  options: UserGuardOptions,
) {
  await assertRequestContract(req, options);
  const serviceClient = createServiceClient();
  const forwardedFor = req.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim() ?? "unknown";
  const fingerprint = (await stableHash(`${forwardedFor}:${req.headers.get("user-agent") ?? ""}`)).slice(0, 32);
  await consumeRateLimit(
    serviceClient,
    options.functionName,
    `public:${fingerprint}`,
    options.rateLimit ?? 20,
    options.rateWindowSeconds ?? 60,
  );
  return serviceClient;
}
