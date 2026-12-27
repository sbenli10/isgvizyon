import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertResolvedHostIsPublic,
  isPublicIpAddress,
  validateRemoteIntegrationUrl,
} from "../../supabase/functions/_shared/remote-url-guard";

const readRepoFile = (relativePath: string) =>
  readFileSync(resolve(process.cwd(), relativePath), "utf8");

describe("Faz 1 — SSRF ve dış kaynak URL doğrulaması", () => {
  it("izinli host listesi tanımlı değilse fail-closed davranır", () => {
    expect(() =>
      validateRemoteIntegrationUrl("https://api.partner.com", "/companies", ""),
    ).toThrow(/ISGKATIP_REMOTE_ALLOWED_HOSTS/);
  });

  it("HTTP, yerel ağ, metadata ve kimlik bilgili URL'leri reddeder", () => {
    const allow = "api.partner.com,*.trusted.example";
    const blockedUrls = [
      "http://api.partner.com",
      "https://api.partner.com:8443",
      "https://user:pass@api.partner.com",
      "https://localhost",
      "https://127.0.0.1",
      "https://169.254.169.254",
      "https://10.0.0.5",
      "https://172.16.0.10",
      "https://192.168.1.1",
      "https://[::1]",
      "https://[fe80::1]",
      "https://[::ffff:127.0.0.1]",
      "https://[64:ff9b::10.0.0.1]",
      "https://2130706433",
      "https://8.8.8.8",
      "https://evil.com",
    ];

    for (const url of blockedUrls) {
      expect(() => validateRemoteIntegrationUrl(url, "/companies", allow), url).toThrow();
    }
  });

  it("aşırı geniş joker allowlist kurallarını reddeder", () => {
    expect(() => validateRemoteIntegrationUrl("https://evil.com", "/companies", "*")).toThrow();
    expect(() => validateRemoteIntegrationUrl("https://evil.com", "/companies", "*.com")).toThrow();
  });

  it("DNS çözümlemesinde özel/iç IP veya boş kayıt dönen hostları reddeder", async () => {
    expect(isPublicIpAddress("127.0.0.1")).toBe(false);
    expect(isPublicIpAddress("169.254.169.254")).toBe(false);
    expect(isPublicIpAddress("198.18.0.1")).toBe(false);
    expect(isPublicIpAddress("::ffff:7f00:1")).toBe(false);
    expect(isPublicIpAddress("64:ff9b::a00:1")).toBe(false);
    expect(isPublicIpAddress("93.184.216.34")).toBe(true);
    expect(isPublicIpAddress("2606:2800:220:1:248:1893:25c8:1946")).toBe(true);

    await expect(
      assertResolvedHostIsPublic("api.partner.com", async (_h, type) => (type === "A" ? ["127.0.0.1"] : [])),
    ).rejects.toThrow(/SSRF/);

    await expect(
      assertResolvedHostIsPublic("api.partner.com", async (_h, type) =>
        type === "A" ? ["93.184.216.34", "10.0.0.2"] : [],
      ),
    ).rejects.toThrow(/SSRF/);

    await expect(
      assertResolvedHostIsPublic("api.partner.com", async () => []),
    ).rejects.toThrow(/çözümlenemedi/);

    await expect(
      assertResolvedHostIsPublic("api.partner.com", async (_h, type) =>
        type === "A" ? ["93.184.216.34"] : [],
      ),
    ).resolves.toEqual(["93.184.216.34"]);
  });

  it("isgkatip-sync global API anahtarlarını yalnızca URL ve DNS doğrulaması sonrasında ve redirect:error ile gönderir", () => {
    const source = readRepoFile("supabase/functions/isgkatip-sync/index.ts");
    const fnIndex = source.indexOf("async function fetchRemoteCompanies");
    const fnBody = source.slice(fnIndex);
    const urlCheckIdx = fnBody.indexOf("validateRemoteIntegrationUrl");
    const dnsCheckIdx = fnBody.indexOf("assertResolvedHostIsPublic");
    const apiKeyIdx = fnBody.indexOf("ISGKATIP_REMOTE_API_KEY");
    const bearerIdx = fnBody.indexOf("ISGKATIP_REMOTE_BEARER");

    expect(urlCheckIdx).toBeGreaterThan(-1);
    expect(dnsCheckIdx).toBeGreaterThan(urlCheckIdx);
    expect(apiKeyIdx).toBeGreaterThan(dnsCheckIdx);
    expect(bearerIdx).toBeGreaterThan(dnsCheckIdx);
    expect(fnBody).toContain('redirect: "error"');
  });

  it("api_path üzerinden alan adı yönlendirme girişimlerini reddeder", () => {
    const allow = "api.partner.com";
    for (const badPath of ["//evil.com/steal", "https://evil.com/steal", "\\evil.com", "/@evil.com"]) {
      expect(() => validateRemoteIntegrationUrl("https://api.partner.com", badPath, allow), badPath).toThrow();
    }
  });

  it("izinli HTTPS alan adı ve geçerli yolu kabul eder", () => {
    const exact = validateRemoteIntegrationUrl(
      "https://api.partner.com/v1",
      "/companies?active=true",
      "api.partner.com",
    );
    expect(exact.toString()).toBe("https://api.partner.com/v1/companies?active=true");

    const wildcard = validateRemoteIntegrationUrl(
      "https://sub.trusted.example",
      "companies",
      "*.trusted.example",
    );
    expect(wildcard.toString()).toBe("https://sub.trusted.example/companies");
  });
});

describe("Faz 1 — Frontend yetki, XSS, token yenileme ve Suspense sözleşmeleri", () => {
  it("App.tsx /osgb/dashboard rotasını FeatureAccessGate ve OsgbAccessGate ile korur", () => {
    const appSource = readRepoFile("src/App.tsx");
    const dashboardRoute = appSource.match(/<Route path="\/osgb\/dashboard"[^\n]+/);
    expect(dashboardRoute?.[0]).toContain('FeatureAccessGate featureKey="osgb.access"');
    expect(dashboardRoute?.[0]).toContain("<OsgbAccessGate><OSGBDashboard /></OsgbAccessGate>");
  });

  it("App.tsx lazy Auth rotalarını Suspense içinde render eder ve çift platform-admin tanımı içermez", () => {
    const appSource = readRepoFile("src/App.tsx");
    for (const routePath of ["/auth", "/admin-login", "/admin/login", "/admin"]) {
      const escaped = routePath.replace(/\//g, "\\/");
      const pattern = new RegExp(
        `path="${escaped}"[\\s\\S]{0,160}<Suspense fallback=\\{<PageLoader \\/>\\}>[\\s\\S]{0,80}<Auth \\/>`,
      );
      expect(appSource, routePath).toMatch(pattern);
    }
    const platformAdminRoutes = appSource.match(/path="\/platform-admin"/g) ?? [];
    expect(platformAdminRoutes).toHaveLength(1);
  });

  it("PlatformAdmin ve Auth yalnızca is_platform_admin === true bayrağını kabul eder", () => {
    const platformAdminSource = readRepoFile("src/pages/PlatformAdmin.tsx");
    const authSource = readRepoFile("src/pages/Auth.tsx");

    expect(platformAdminSource).not.toContain('profile?.role === "owner"');
    expect(platformAdminSource).not.toContain('profile?.role === "platform_admin"');
    expect(platformAdminSource).toContain("return profile?.is_platform_admin === true;");

    expect(authSource).not.toContain('data?.role === "owner"');
    expect(authSource).not.toContain('data?.role === "platform_admin"');
    expect(authSource).toContain("const isAdmin = data?.is_platform_admin === true;");
  });

  it("AuthContext DOM XSS içermemeli ve access_token yenilendiğinde session state'ini güncellemeli", () => {
    const authContextSource = readRepoFile("src/contexts/AuthContext.tsx");
    expect(authContextSource).not.toContain("document.body.innerHTML");
    expect(authContextSource).toContain("prevSession?.access_token === nextSession?.access_token");
    expect(authContextSource).toContain("prevSession?.expires_at === nextSession?.expires_at");
  });

  it("AuthCallback fallback oturumu localStorage yerine sekme ömürlü sessionStorage ile sınırlar", () => {
    const callbackSource = readRepoFile("src/pages/AuthCallback.tsx");
    expect(callbackSource).not.toContain("localStorage.setItem(EXTENSION_AUTH_STORAGE_KEY");
    expect(callbackSource).toContain("sessionStorage.setItem(EXTENSION_AUTH_STORAGE_KEY");
    expect(callbackSource).toContain("clearExtensionAuthFallback");
  });
});

describe("Faz 1 — Edge Function ve Chrome eklenti güvenlik sertleştirmeleri", () => {
  it("send-report-email HTML escape ve allowlist CORS kullanır", () => {
    const source = readRepoFile("supabase/functions/send-report-email/index.ts");
    expect(source).toContain("escapeHtml");
    expect(source).toContain("getCorsHeaders");
    expect(source).not.toContain('"Access-Control-Allow-Origin": "*"');
  });

  it("analyze-image emekli Claude modeli yerine _shared/gemini.ts ve dinamik MIME tipi kullanır", () => {
    const source = readRepoFile("supabase/functions/analyze-image/index.ts");
    expect(source).toContain("../_shared/gemini.ts");
    expect(source).toContain("getCorsHeaders");
    expect(source).not.toContain("claude-3-5-sonnet");
    expect(source).not.toContain('media_type: "image/jpeg"');
  });

  it("chrome-extension manifest.json üretimde localhost/127.0.0.1 izinleri içermez", () => {
    const manifestSource = readRepoFile("chrome-extension/manifest.json");
    expect(manifestSource).not.toContain("http://localhost");
    expect(manifestSource).not.toContain("http://127.0.0.1");
  });
});
