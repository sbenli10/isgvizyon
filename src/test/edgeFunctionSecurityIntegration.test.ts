import { describe, expect, it } from "vitest";
import manifest from "../../supabase/functions/security-manifest.json";

const baseUrl = process.env.EDGE_SECURITY_TEST_URL?.replace(/\/$/, "");
const anonKey = process.env.EDGE_SECURITY_TEST_ANON_KEY;
const userToken = process.env.EDGE_SECURITY_TEST_USER_TOKEN;
const foreignOrganizationId = process.env.EDGE_SECURITY_TEST_FOREIGN_ORG_ID;

describe.skipIf(!baseUrl || !anonKey)("Edge Function yetkisiz erişim entegrasyonu", () => {
  for (const functionName of manifest.user) {
    it(`${functionName} anonim isteği reddeder`, async () => {
      const response = await fetch(`${baseUrl}/${functionName}`, {
        method: "POST",
        headers: { apikey: anonKey!, "Content-Type": "application/json" },
        body: "{}",
      });
      expect([401, 403]).toContain(response.status);
    });
  }

  it.skipIf(!userToken || !foreignOrganizationId)("farklı organizasyona compliance erişimini reddeder", async () => {
    const response = await fetch(`${baseUrl}/compliance-check`, {
      method: "POST",
      headers: {
        apikey: anonKey!,
        Authorization: `Bearer ${userToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "GET_DASHBOARD", data: { orgId: foreignOrganizationId } }),
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "cross_organization_access" } });
  });
});
