import { expect, test } from "@playwright/test";

test.describe("fault tolerance in the browser", () => {
  test("keeps the public shell usable when REST calls return 500, 502, 503 or 504", async ({ page }) => {
    for (const status of [500, 502, 503, 504]) {
      await page.route("**/rest/v1/**", async (route) => {
        await route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify({ message: "simulated failure" }),
        });
      });
      await page.goto("/landing");
      await expect(page.locator("body")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.unroute("**/rest/v1/**");
    }
  });

  test("shows the offline banner and clears it after recovery", async ({ page, context }) => {
    await page.goto("/landing");
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.getByText("İnternet bağlantısı yok")).toBeVisible();
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.getByText("İnternet bağlantısı yok")).toHaveCount(0);
  });

  test("survives corrupt localStorage and protects authenticated routes", async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("isgvizyon-sidebar-sections", "{bad");
      window.sessionStorage.setItem("broken", "null");
    });
    await page.goto("/auth");
    await expect(page.locator('input[name="email"]')).toBeVisible();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/landing/);
    await expect(page.locator("body")).toBeVisible();
  });
});
