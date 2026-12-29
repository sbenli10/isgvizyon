import { expect, test } from "@playwright/test";

// Run against the local Vite dev server only, never a deployed application.
test("showcase: theme, keyboard and responsive numbers", async ({ page }) => {
  const url = new URL("/tests/uiux/showcase.html", "http://127.0.0.1:5237");
  await page.route("**/*", route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto(url.href);
  await expect(page.locator("html")).toHaveClass("dark");
  for (const width of [320, 360, 390, 768, 1024, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator(".ui-number")).toHaveCount(3);
    expect(await page.locator(".ui-number").evaluateAll(nodes => nodes.every(el => el.scrollWidth <= el.clientWidth))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const save = page.getByRole("button", { name: "Kaydet" });
  await save.hover();
  await page.screenshot({ path: "docs/uiux/audit/uiux2/hover-dark.jpg" });
  await save.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(save).toBeFocused();
  await page.screenshot({ path: "docs/uiux/audit/uiux2/focus-dark.jpg" });
  await page.mouse.move(0, 0);
  await page.keyboard.down("Space");
  await page.screenshot({ path: "docs/uiux/audit/uiux2/active-dark.jpg" });
  await page.keyboard.up("Space");
  await page.getByRole("button", { name: "Tema" }).click();
  await page.getByRole("menuitemradio", { name: "Açık" }).click();
  await expect(page.locator("html")).toHaveClass("light");
  await page.reload();
  await expect(page.locator("html")).toHaveClass("light");
  await expect(page.getByRole("button", { name: "Gönder" })).toBeDisabled();
  const trigger = page.getByRole("button", { name: "Önizle" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kapat" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await save.click();
  await expect(page.locator("[data-sonner-toaster]")).toHaveAttribute("data-theme", "light");
});
