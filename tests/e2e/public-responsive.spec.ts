import { expect, test } from "@playwright/test";

const viewports = [
  { name: "320", width: 320, height: 720 },
  { name: "360", width: 360, height: 740 },
  { name: "375", width: 375, height: 812 },
  { name: "390", width: 390, height: 844 },
  { name: "414", width: 414, height: 896 },
  { name: "768", width: 768, height: 1024 },
  { name: "1024", width: 1024, height: 768 },
  { name: "1440", width: 1440, height: 900 },
  { name: "1920", width: 1920, height: 1080 },
];

const publicRoutes = [
  "/landing",
  "/landing/features",
  "/landing/pricing",
  "/landing/integrations",
  "/auth",
  "/privacy-policy",
  "/firma-girisi",
];

async function measureOverflow(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    return {
      overflow: root.scrollWidth - window.innerWidth,
      bodyOverflow: getComputedStyle(document.body).overflowX,
      rootOverflow: getComputedStyle(root).overflowX,
    };
  });
}

for (const viewport of viewports) {
  test(`public screens stay within ${viewport.name}px without horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    for (const route of publicRoutes) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("body")).toBeVisible();
      const metrics = await measureOverflow(page);
      expect(metrics.bodyOverflow, `${route} body overflow mask`).not.toBe("hidden");
      expect(metrics.rootOverflow, `${route} root overflow mask`).not.toBe("hidden");
      expect(metrics.overflow, `${route} overflow at ${viewport.name}px`).toBeLessThanOrEqual(1);
    }
  });
}
