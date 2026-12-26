import { expect, test } from "@playwright/test";

const email = process.env.E2E_TEST_EMAIL || process.env.PLAYWRIGHT_TEST_EMAIL;
const password = process.env.E2E_TEST_PASSWORD || process.env.PLAYWRIGHT_TEST_PASSWORD;
const hasCredentials = Boolean(email && password);

test.describe("authenticated staging flows", () => {
  test.skip(!hasCredentials, "E2E_TEST_EMAIL and E2E_TEST_PASSWORD are required for authenticated flows.");

  test("signs in and opens the main operational lists", async ({ page }) => {
    await page.goto("/auth");
    await page.locator('input[name="email"]').fill(email!);
    await page.locator('input[name="password"]').fill(password!);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((url) => !url.pathname.startsWith("/auth"), { timeout: 30000 });

    for (const route of ["/dashboard", "/companies", "/employees", "/notifications"]) {
      await page.goto(route);
      await expect(page.locator("body")).toBeVisible();
      await expect(page).not.toHaveURL(/\/landing/);
    }
  });
});
