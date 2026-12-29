import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "visual.spec.ts",
  reporter: "list",
  outputDir: "../../node_modules/.cache/uiux-playwright",
  use: { browserName: "chromium", channel: "chrome", serviceWorkers: "block" },
  webServer: {
    command: "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5237 --strictPort",
    cwd: process.cwd(),
    url: "http://127.0.0.1:5237/tests/uiux/showcase.html",
    reuseExistingServer: true,
    env: { VITE_SUPABASE_URL: "http://127.0.0.1:59991", VITE_SUPABASE_ANON_KEY: "audit-only", VITE_SENTRY_DSN: "" },
  },
});
