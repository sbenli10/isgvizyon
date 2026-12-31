import { expect, test, type Page } from "@playwright/test";

const routes = ["/landing", "/landing/features", "/auth"] as const;
const themes = ["light", "dark"] as const;
const viewports = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
] as const;

function channel(value: number) {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(rgb: [number, number, number]) {
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

function contrast(a: [number, number, number], b: [number, number, number]) {
  const lighter = Math.max(luminance(a), luminance(b));
  const darker = Math.min(luminance(a), luminance(b));
  return (lighter + 0.05) / (darker + 0.05);
}

function parseRgb(input: string): [number, number, number] | null {
  const match = input.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

async function applyTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((value) => {
    localStorage.setItem("denetron-theme", value);
  }, theme);
}

async function sampleContrast(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((node) => {
    const style = getComputedStyle(node);
    let background = style.backgroundColor;
    let current: HTMLElement | null = node as HTMLElement;
    while (current && (background === "rgba(0, 0, 0, 0)" || background === "transparent")) {
      current = current.parentElement;
      if (!current) break;
      background = getComputedStyle(current).backgroundColor;
    }
    return { color: style.color, background, text: (node.textContent || "").trim().slice(0, 80) };
  });
}

for (const theme of themes) {
  for (const viewport of viewports) {
    test(`public contrast ${theme} ${viewport.name}`, async ({ page }) => {
      await applyTheme(page, theme);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      for (const route of routes) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await expect(page.locator("body")).toBeVisible();
        await expect(page.locator("html")).toHaveClass(new RegExp(theme));

        const selectors =
          route === "/auth"
            ? ["h1", "label", "button[type='submit']"]
            : route === "/landing/features"
              ? ["h1", "button:has-text('Tümü')", "input[placeholder='Özelliklerde ara...']"]
              : ["h1", "header"];

        for (const selector of selectors) {
          const sample = await sampleContrast(page, selector);
          const fg = parseRgb(sample.color);
          const bg = parseRgb(sample.background);
          expect(fg, `${route} ${selector} color`).toBeTruthy();
          expect(bg, `${route} ${selector} background`).toBeTruthy();
          const ratio = contrast(fg!, bg!);
          expect(ratio, `${theme} ${viewport.name} ${route} ${selector} "${sample.text}" ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
        }
      }

      if (viewport.width === 390) {
        await page.goto("/auth", { waitUntil: "domcontentloaded" });
        await expect(page.locator(".isgvizyon-auth-showcase")).toBeHidden();
        await expect(page.locator(".lg\\:hidden").getByText("İSGVizyon")).toBeVisible();
      }

      if (viewport.width === 1440) {
        await page.goto("/auth", { waitUntil: "domcontentloaded" });
        await expect(page.locator(".isgvizyon-auth-showcase")).toBeVisible();
        const box = await page.locator(".isgvizyon-auth-showcase").boundingBox();
        expect(box?.height ?? 0).toBeGreaterThan(800);
      }
    });
  }
}
