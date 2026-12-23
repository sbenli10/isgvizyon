import { expect, test } from "@playwright/test";

const viewports = [
  { name: "320", width: 320, height: 720 },
  { name: "375", width: 375, height: 812 },
  { name: "390", width: 390, height: 844 },
  { name: "768", width: 768, height: 1024 },
  { name: "1024", width: 1024, height: 768 },
  { name: "1440", width: 1440, height: 900 },
  { name: "1920", width: 1920, height: 1080 },
];

for (const viewport of viewports) {
  test(`landing and auth stay usable at ${viewport.name}px`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    await page.goto("/landing");
    await expect(page.locator("body")).toBeVisible();
    const landingOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(landingOverflow).toBeLessThanOrEqual(8);

    await page.goto("/auth");
    await expect(page.locator('input[name="email"]')).toBeVisible();
    const authOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(authOverflow).toBeLessThanOrEqual(8);
  });
}
