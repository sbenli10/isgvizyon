export type OrganizationSecurityContext = {
  organizationId: string | null;
  role: string | null;
  memberships: Array<{ organization_id: string; role: string }>;
};

export type OrganizationAccessDecision =
  | { allowed: true; organizationId: string; role: string }
  | { allowed: false; code: "organization_required" | "cross_organization_access" | "insufficient_role" };

export function parseBearerToken(value: string | null) {
  const match = value?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export function evaluateOrganizationAccess(
  context: OrganizationSecurityContext,
  requestedOrganizationId?: unknown,
  allowedRoles?: string[],
): OrganizationAccessDecision {
  const requested = typeof requestedOrganizationId === "string" ? requestedOrganizationId.trim() : "";
  const targetOrganizationId = requested || context.organizationId;
  if (!targetOrganizationId) return { allowed: false, code: "organization_required" };

  const membership = context.memberships.find((item) => item.organization_id === targetOrganizationId);
  const legacyProfileMembership = context.organizationId === targetOrganizationId;
  if (!membership && !legacyProfileMembership) return { allowed: false, code: "cross_organization_access" };

  const role = (membership?.role ?? context.role ?? "").toLowerCase();
  if (allowedRoles?.length && !allowedRoles.includes(role)) return { allowed: false, code: "insufficient_role" };
  return { allowed: true, organizationId: targetOrganizationId, role };
}

async function sha256(value: string) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

export async function constantTimeEqual(left: string, right: string) {
  const [a, b] = await Promise.all([sha256(left), sha256(right)]);
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

export async function stableHash(value: string) {
  return Array.from(await sha256(value))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
