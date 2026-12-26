import { test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const shots = [
  { route: "/landing", name: "landing" },
  { route: "/auth", name: "auth" },
  { route: "/landing/pricing", name: "pricing" },
  { route: "/firma-girisi", name: "firma-girisi" },
];

test("capture mobile and desktop screenshots of public screens", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });

  for (const shot of shots) {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(shot.route, { waitUntil: "networkidle" });
    await page.screenshot({ path: `/opt/cursor/artifacts/phase24-${shot.name}-375.png`, fullPage: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(shot.route, { waitUntil: "networkidle" });
    await page.screenshot({ path: `/opt/cursor/artifacts/phase24-${shot.name}-1440.png`, fullPage: true });
  }
});
