import { describe, expect, it } from "vitest";
import { breadcrumbsForPath } from "@/lib/appBreadcrumbs";
import { visibleCommandRoutes } from "@/lib/commandRoutes";

describe("Industrial Intelligence Pro 2.0 shell", () => {
  it("builds real breadcrumbs for dashboard and nested OSGB panels", () => {
    expect(breadcrumbsForPath("/dashboard").map((item) => item.label)).toEqual(["Komuta", "Kontrol Merkezi"]);
    expect(breadcrumbsForPath("/osgb", "?panel=finance").map((item) => item.label)).toEqual([
      "OSGB ve sistem",
      "OSGB Yönetimi",
      "Finans",
    ]);
    expect(breadcrumbsForPath("/companies")[1]?.label).toBe("Firma Yönetimi");
  });

  it("keeps plan and role gates on command palette routes", () => {
    const locked = visibleCommandRoutes({
      canAccessOsgb: false,
      canAccessIsgBot: false,
      canManagePlatform: false,
    }).map((route) => route.path);
    expect(locked).toContain("/dashboard");
    expect(locked).toContain("/companies");
    expect(locked).toContain("/capa");
    expect(locked).not.toContain("/osgb");
    expect(locked).not.toContain("/platform-admin");

    const open = visibleCommandRoutes({
      canAccessOsgb: true,
      canAccessIsgBot: true,
      canManagePlatform: true,
    }).map((route) => route.path);
    expect(open).toContain("/osgb");
    expect(open).toContain("/platform-admin");
  });
});
