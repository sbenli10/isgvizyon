import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { activeMenuItem, flattenMenu, normalizeMenuText, useAppNavigation } from "@/hooks/useAppNavigation";

const access = vi.hoisted(() => ({
  organization: true, session: true, admin: true, loading: false, trialExpired: false, features: [] as string[],
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: null, profile: { organization_id: access.organization ? "org" : null, is_platform_admin: access.admin } }),
}));
vi.mock("@/hooks/usePlanLimits", () => ({
  usePlanLimits: () => ({
    loading: access.loading, isTrialExpired: access.trialExpired, isDemoActive: false,
    hasAccess: (key: string) => ({ allowed: access.features.includes(key) }),
  }),
}));
vi.mock("@/lib/platformAdminSession", () => ({ hasPlatformAdminSession: () => access.session }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const features = ["osgb.access", "bulk_capa.access", "isg_bot.access", "blueprint_analyzer.access", "certificates.monthly"];
const urls = () => flattenMenu(renderHook(useAppNavigation).result.current.groups).map(({ item }) => item.url);

describe("Application shell navigation", () => {
  it.each(["İŞ GÜVENLİĞİ", "iş güvenliği", "IS GUVENLIGI"])("normalizes %s for Turkish search", value => {
    expect(normalizeMenuText(value)).toBe("is guvenligi");
  });

  it("keeps nested routes and prefers a specific tab or child over a parent", () => {
    Object.assign(access, { features });
    const { result } = renderHook(useAppNavigation);
    expect(activeMenuItem(result.current.groups, "/osgb", "?panel=personnel")?.item.title).toBe("Personel Havuzu");
    expect(activeMenuItem(result.current.groups, "/dashboard/certificates/history", "")?.item.title).toBe("Sertifika Geçmişi");
    expect(activeMenuItem(result.current.groups, "/dashboard-unknown", "")).toBeUndefined();
    expect(flattenMenu(result.current.groups).filter(({ item }) => item.url.startsWith("/osgb?panel="))).toHaveLength(13);
  });

  it("excludes gated destinations and their children when the plan does not allow them", () => {
    Object.assign(access, { features: [], admin: false });
    const entries = urls();
    expect(entries).toContain("/capa");
    expect(entries).toContain("/evacuation-editor/history");
    expect(entries.filter(url => /^\/(osgb|bulk-capa|blueprint-analyzer|isg-bot|dashboard\/certificates|platform-admin)/.test(url))).toEqual([]);
  });

  it("requires both admin checks and an organization for OSGB", () => {
    Object.assign(access, { features, organization: false, admin: true, session: false });
    const entries = urls();
    expect(entries).not.toContain("/platform-admin");
    expect(entries).not.toContain("/osgb");
    Object.assign(access, { organization: true, admin: false, session: true });
    expect(urls()).not.toContain("/platform-admin");
  });

  it("does not expose paid destinations while loading or after trial expiry", () => {
    Object.assign(access, { features, loading: true });
    expect(urls()).not.toContain("/bulk-capa");
    Object.assign(access, { loading: false, trialExpired: true });
    expect(urls()).not.toContain("/osgb");
  });
});
