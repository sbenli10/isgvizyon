import { describe, expect, it } from "vitest";
import { loginSchema } from "../lib/validation";
import { loginErrorMessage, toAppError } from "../lib/errors";
import { canUseFeature } from "../lib/access";
import { canReadFeature } from "../lib/directory";
import { resolveProtectedDestination } from "../lib/routeGuard";
import { chooseStartupWorkspace } from "../lib/workspaces";
import { mergeNotification } from "../lib/notifications";
import type { BillingOverview, Notification, Workspace } from "../types/domain";

const workspace = (id: string, current = false): Workspace => ({ workspace_id: id, workspace_name: id, workspace_type: "joined_organization", role: "staff", is_active: true, is_current: current });

describe("Faz 1 güvenli çekirdek", () => {
  it("geçersiz e-postayı engeller", () => expect(loginSchema.safeParse({ email: "hata", password: "x" }).success).toBe(false));
  it("hatalı şifreyi güvenli mesaja dönüştürür", () => expect(loginErrorMessage({ message: "Invalid login credentials" })).toBe("E-posta veya şifre hatalı."));
  it("oturumsuz ve askıya alınmış kullanıcıyı korumalı ekrana almaz", () => {
    expect(resolveProtectedDestination("unauthenticated")).toContain("giris");
    expect(resolveProtectedDestination("suspended")).toContain("yetkisiz");
  });
  it("tek organizasyonu otomatik seçer", () => expect(chooseStartupWorkspace([workspace("a")], null).selected?.workspace_id).toBe("a"));
  it("birden fazla organizasyonda seçim ister", () => expect(chooseStartupWorkspace([workspace("a"), workspace("b")], null).selected).toBeNull());
  it("üye olunmayan saklı organizasyonu kabul etmez", () => expect(chooseStartupWorkspace([workspace("a"), workspace("b")], "x").selected).toBeNull());
  it("bilinmeyen feature erişimini kapalı tutar", () => expect(canUseFeature({ entitlements: [] } as unknown as BillingOverview, "unknown.key")).toBe(false));
  it("salt okunur erişimde bilinmeyen feature kapalıdır", () => expect(canReadFeature({ entitlements: [] } as unknown as BillingOverview, "unknown.key")).toBe(false));
  it("yazma limiti dolsa da etkin feature salt okunur listeyi kapatmaz", () => expect(canReadFeature({ entitlements: [{ featureKey: "companies.count", isEnabled: true, allowed: false }] } as unknown as BillingOverview, "companies.count")).toBe(true));
  it("ağ hatasını kontrollü çevrimdışı hataya dönüştürür", () => expect(toAppError(new Error("Network request failed")).code).toBe("offline"));
  it("realtime bildirimi iki kez eklemez", () => {
    const item = { id: "n1" } as Notification;
    expect(mergeNotification([item], item)).toHaveLength(1);
  });
  it("bildirim realtime kanalı abone olmadan önce callback ekler ve benzersiz konu kullanır", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../hooks/useNotifications.ts", import.meta.url), "utf8"));
    expect(source.indexOf("channel.on(")).toBeLessThan(source.indexOf("channel.subscribe("));
    expect(source).toContain("notificationChannelSequence");
    expect(source).toContain("organizationId");
  });
  it("çıkış cihaz oturumunu kapatır, cache'i temizler ve giriş ekranına yönlendirir", async () => {
    const fs = await import("node:fs/promises");
    const authSource = await fs.readFile(new URL("../providers/AuthProvider.tsx", import.meta.url), "utf8");
    const profileSource = await fs.readFile(new URL("../app/(app)/(tabs)/profil.tsx", import.meta.url), "utf8");
    expect(authSource).toContain('signOut({ scope: "local" })');
    expect(authSource).toContain("queryClient.clear()");
    expect(authSource).toContain("activeOrganizationStorage.clear()");
    expect(profileSource).toContain('router.replace("/(auth)/giris"');
  });
  it("ortak geri butonu güvenli bir fallback route kullanır", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../components/ui.tsx", import.meta.url), "utf8"));
    expect(source).toContain("export function BackButton");
    expect(source).toContain("router.canGoBack()");
    expect(source).toContain("router.replace(fallback");
  });
});
