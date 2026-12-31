import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
// Run from the repository root. No real credentials or remote requests.
process.env.VITE_SUPABASE_URL = "http://127.0.0.1:59991";
process.env.VITE_SUPABASE_ANON_KEY = "audit-only";
process.env.VITE_SENTRY_DSN = "";
const base = "http://127.0.0.1:5239";
const phase = process.argv[2];
assert.ok(["before", "after"].includes(phase));
const folder = process.argv[3] ?? "node_modules/.e1-" + phase + "-" + Date.now();
assert.ok(!fs.existsSync(folder), "Use a clean audit output directory");
fs.mkdirSync(folder, { recursive: true });
const paths = { dashboard: "/dashboard", companies: "/companies?view=cards", profile: "/profile", training: "/egitim-katilimi" };
const user = { id: "00000000-0000-4000-8000-000000000001", email: "uzman@example.test", role: "authenticated", aud: "authenticated", app_metadata: {}, user_metadata: { full_name: "Örnek Uzman" } };
const profile = { ...user, role: "user", name: "Örnek Uzman", full_name: "Örnek Uzman", is_active: true, organization_id: "00000000-0000-4000-8000-000000000002" };
const company = { name: "Örnek Çelik Üretim", id: "00000000-0000-4000-8000-000000000003", is_active: true, employee_count: 1248, hazard_class: "Çok Tehlikeli", created_at: "2025-01-01", user_id: user.id, organization_id: profile.organization_id };
const rows = [];
const failures = [];
async function main() {
    const vite = await import("vite");
    const server = await vite.createServer({ server: { host: "127.0.0.1", port: 5239, strictPort: true }, logLevel: "error" });
    await server.listen();
    let browser;
    try {
        browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-background-networking"] });
        for (const theme of ["light", "dark"]) {
            const ctx = await browser.newContext({ colorScheme: theme === "light" ? "dark" : "light", serviceWorkers: "block", reducedMotion: "reduce", locale: "tr-TR", viewport: { width: 1440, height: 900 } });
            await ctx.addInitScript(({ user, theme }) => {
                if (!localStorage.getItem("denetron-theme"))
                    localStorage.setItem("denetron-theme", theme);
                localStorage.setItem("sb-127-auth-token", JSON.stringify({ user, access_token: "synthetic", refresh_token: "synthetic", expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer" }));
                window.e1first = null;
                const watch = () => { if (!window.e1first && getComputedStyle(document.body).backgroundColor !== "rgba(0, 0, 0, 0)")
                    window.e1first = [document.documentElement.className, getComputedStyle(document.body).backgroundColor]; };
                const tick = () => { if (document.body)
                    watch(); if (!window.e1first)
                    requestAnimationFrame(tick); };
                requestAnimationFrame(tick);
            }, { user, theme });
            await ctx.route("**/*", route => {
                const request = route.request(), url = new URL(request.url());
                if (url.origin === base)
                    return route.continue();
                if (url.origin !== "http://127.0.0.1:59991")
                    return route.abort();
                const resource = url.pathname.split("/").pop();
                const list = resource === "companies" ? [company] : resource === "profiles" ? [profile] : [];
                const headers = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, HEAD, POST, OPTIONS", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range", "content-range": list.length ? "0-0/1" : "*/0" };
                const data = request.headers().accept?.includes("object+json") ? (list[0] || null) : list;
                return route.fulfill({ status: request.method() === "OPTIONS" ? 204 : 200, headers, json: resource === "user" ? user : data });
            });
            const page = await ctx.newPage();
            page.on("pageerror", e => failures.push(e.message.slice(0, 160)));
            for (const [name, path] of Object.entries(paths)) {
                await page.setViewportSize({ width: 1440, height: 900 });
                await page.goto(base + path);
                const root = page.locator(".app-page-surface");
                try {
                    await root.locator("h1").first().waitFor({ timeout: 22000 });
                }
                catch (e) {
                    console.log("missing", page.url(), (await page.locator("body").innerText()).slice(0, 250));
                    throw e;
                }
                const decline = page.getByRole("button", { name: "Reddet", exact: true });
                if (await decline.count())
                    await decline.first().click();
                await page.evaluate(() => document.fonts.ready);
                await page.waitForTimeout(1000);
                if (await decline.count())
                    await decline.first().click();
                await decline.first().waitFor({ state: "hidden" });
                if (name === "companies")
                    await page.getByText(company.name, { exact: true }).first().waitFor({ timeout: 7000 });
                for (const width of [1440, 390, 320, 768, 1024]) {
                    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
                    await page.waitForTimeout(250);
                    const shot = name + "-" + theme + "-" + width;
                    if (width === 1440 || width === 390)
                        await page.screenshot({ path: folder + "/" + shot + ".png", animations: "disabled" });
                    const result = await page.evaluate(() => {
                        const html = document.documentElement;
                        const style = getComputedStyle(html);
                        const rgb = s => s.match(/[\d.]+/g)?.map(Number);
                        const lum = c => c.slice(0, 3).map(x => x / 255).map(x => x <= 0.04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0);
                        const ratio = (a, b) => Number(((Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05)).toFixed(2));
                        const from = k => {
                            const probe = document.createElement("i");
                            probe.style.backgroundColor = "hsl(var(--" + k + "))";
                            document.body.append(probe);
                            const color = getComputedStyle(probe).backgroundColor;
                            probe.remove();
                            return color;
                        };
                        const colors = Object.fromEntries(["primary", "primary-foreground", "background", "card", "sidebar", "foreground", "muted-foreground", "ring", "input", "success", "info", "warning", "destructive", "risk-low", "risk-medium", "risk-high", "risk-critical"].map(k => [k, from(k)]));
                        const contrasts = Object.fromEntries(["foreground", "muted-foreground", "primary", "ring", "input", "success", "info", "warning", "destructive", "risk-low", "risk-medium", "risk-high", "risk-critical"].map(k => [k, ratio(rgb(colors[k]), rgb(colors.card))]));
                        const buttons = [...document.querySelectorAll(".app-page-surface :is(button, a):is(.ui-action, .bg-primary, .bg-warning):not(:disabled)")]
                            .filter(el => el.clientWidth)
                            .map(el => {
                                const { backgroundColor, color } = getComputedStyle(el);
                                return [backgroundColor, color, ratio(rgb(backgroundColor), rgb(color))];
                            });
                        const button = buttons.sort((a, b) => a[2] - b[2])[0];
                        const field = document.querySelector(".app-page-surface input:not([type=hidden])");
                        const form = field && getComputedStyle(field);
                        const measure = () => ({ width: html.scrollWidth, surface: document.querySelector(".app-page-surface").scrollWidth, available: document.querySelector(".app-page-surface").clientWidth, overflow: [...document.querySelectorAll(".app-page-surface .ui-number, .app-page-surface button, .app-page-surface h1")].filter(x => x.scrollWidth > x.clientWidth + 1 && x.clientWidth).map(x => x.textContent.slice(0, 25)).slice(0, 8) });
                        const low = [];
                        for (const node of document.querySelectorAll(".app-page-surface :is(h1,h2,h3,p,span,button,label,td,th,div)")) {
                            if (!node.clientWidth || node.children.length > 3 || !Array.from(node.childNodes).some(n => n.nodeType === 3 && n.textContent.trim()))
                                continue;
                            let bg, el = node;
                            while (el) {
                                const s = getComputedStyle(el);
                                if (s.backgroundImage !== "none")
                                    break;
                                if (s.backgroundColor !== "rgba(0, 0, 0, 0)") {
                                    if (!s.backgroundColor.startsWith("rgba"))
                                        bg = s.backgroundColor;
                                    break;
                                }
                                el = el.parentElement;
                            }
                            if (!bg)
                                continue;
                            const s = getComputedStyle(node), c = ratio(rgb(s.color), rgb(bg));
                            if (c < 4.5 && !node.closest(":disabled"))
                                low.push([node.textContent.trim().slice(0, 20), c, s.color, bg, node.className.slice(0, 50)]);
                        }
                        const normal = measure();
                        const risk = document.querySelector(".ui-risk");
                        const sidebar = document.querySelector('[data-sidebar="sidebar"]');
                        const sidebarColor = sidebar && getComputedStyle(sidebar).backgroundColor;
                        const motion = style.getPropertyValue("--motion-fast");
                        html.style.fontSize = "200%";
                        const enlarged = measure();
                        html.style.fontSize = "";
                        return {
                            sidebarColor, risk: risk && [risk.textContent, getComputedStyle(risk).color], low,
                            theme: html.className, first: window.e1first, body: getComputedStyle(document.body).backgroundColor,
                            scheme: getComputedStyle(document.body).colorScheme, colors, contrasts, normal, enlarged, button,
                            form: form && [form.backgroundColor, form.color, form.colorScheme], motion
                        };
                    });
                    rows.push({ shot, ...result });
                    if (phase === "after") {
                        const expected = theme === "light" ? "rgb(244, 246, 248)" : "rgb(16, 22, 24)";
                        const check = (ok, reason) => { if (!ok)
                            failures.push(shot + ": " + reason); };
                        check(result.first?.[0] === theme && result.first?.[1] === expected, "first frame");
                        check(result.theme === theme && result.scheme === theme && result.body === expected, "theme");
                        const palette = theme === "light"
                            ? ["rgb(0, 107, 99)", "rgb(255, 255, 255)", "rgb(18, 44, 44)", "rgb(25, 38, 43)"]
                            : ["rgb(107, 224, 203)", "rgb(25, 33, 36)", "rgb(14, 34, 34)", "rgb(243, 247, 248)"];
                        check(["primary", "card", "sidebar", "foreground"].every((k, i) => result.colors[k] === palette[i]), "brand palette");
                        check(result.normal.width === width && result.enlarged.width === width, "document overflow");
                        check(result.normal.surface <= result.normal.available + 1 && result.enlarged.surface <= result.enlarged.available + 1, "surface overflow");
                        check(!result.normal.overflow.length && !result.enlarged.overflow.length, "control overflow");
                        check(!result.low.length, "opaque text contrast");
                        check(result.button?.[2] >= 4.5, "button contrast");
                        check(!result.form || result.form[2] === theme, "control scheme");
                        check(result.contrasts.ring >= 3 && result.contrasts.input >= 3, "ring/input");
                        check(["foreground", "muted-foreground", "primary", "success", "info", "warning", "destructive", "risk-low", "risk-medium", "risk-high", "risk-critical"].every(k => result.contrasts[k] >= 4.5), "palette contrast");
                        check(result.motion.trim() === "0ms", "reduced motion");
                        if (width >= 1024)
                            check(result.sidebarColor === result.colors.sidebar, "sidebar background");
                        if (name === "companies")
                            check(result.risk?.[1] === result.colors["risk-critical"], "risk color");
                    }
                    console.log(shot, result.theme, result.scheme, result.normal.width, result.enlarged.width, result.enlarged.overflow.join("|"), result.button?.[2], result.form?.join(" "));
                }
            }
            await page.setViewportSize({ width: 1440, height: 900 });
            await page.reload();
            await page.locator(".app-page-surface h1").first().waitFor();
            await page.keyboard.press("Tab");
            const focus = await page.evaluate(() => { const el = document.activeElement; return [el.tagName, getComputedStyle(el).outlineStyle, getComputedStyle(el).outlineWidth]; });
            console.log("focus", focus);
            if (phase === "after") {
                assert.equal(focus[1], "solid");
                assert.ok(parseFloat(focus[2]) >= 2);
                assert.equal(await page.evaluate(() => localStorage.getItem("denetron-theme")), theme);
                assert.equal(await page.evaluate(() => document.documentElement.className), theme);
            }
            console.log("reload", await page.evaluate(() => [document.documentElement.className, localStorage.getItem("denetron-theme"), window.e1first]));
            await page.getByRole("button", { name: "Tema", exact: true }).first().click({ timeout: 5000 });
            await page.getByRole("menuitemradio", { name: "Sistem" }).click({ timeout: 5000 });
            await page.waitForTimeout(250);
            assert.deepEqual(await page.evaluate(() => [document.documentElement.className, localStorage.getItem("denetron-theme")]), [theme === "light" ? "dark" : "light", "system"]);
            await page.emulateMedia({ colorScheme: theme });
            await page.waitForTimeout(250);
            assert.deepEqual(await page.evaluate(() => [document.documentElement.className, localStorage.getItem("denetron-theme")]), [theme, "system"]);
            await page.reload();
            await page.locator(".app-page-surface h1").first().waitFor();
            assert.deepEqual(await page.evaluate(() => [document.documentElement.className, localStorage.getItem("denetron-theme")]), [theme, "system"]);
            await ctx.close();
        }
        if (failures.length)
            throw new Error(failures.join("\n"));
    }
    finally {
        fs.writeFileSync(folder + "/measurements.json", JSON.stringify(rows, null, 2));
        await browser?.close();
        await server.close();
    }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
