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
const folder = process.argv[3] ?? "node_modules/.e2-" + phase + "-" + Date.now();
assert.ok(!fs.existsSync(folder), "Use a clean audit output directory");
fs.mkdirSync(folder, { recursive: true });
const paths = { dashboard: "/dashboard", companies: "/companies?view=cards", profile: "/profile", training: "/egitim-katilimi", employees: "/employees", capa: "/capa", risk: "/risk-wizard", components: "/tests/uiux/showcase.html" };
const user = { id: "00000000-0000-4000-8000-000000000001", email: "uzman@example.test", role: "authenticated", aud: "authenticated", app_metadata: {}, user_metadata: { full_name: "Örnek Uzman" } };
const profile = { ...user, role: "user", name: "Örnek Uzman", full_name: "Örnek Uzman", is_active: true, organization_id: "00000000-0000-4000-8000-000000000002" };
const company = { name: "Örnek Çelik Üretim", id: "00000000-0000-4000-8000-000000000003", is_active: true, employee_count: 1248, hazard_class: "Çok Tehlikeli", created_at: "2025-01-01", user_id: user.id, organization_id: profile.organization_id };
const employees = Array.from({ length: 26 }, (_, i) => ({
    id: "00000000-0000-4000-8000-" + String(i+10).padStart(12,"0"), company_id: company.id, is_active: true,
    first_name: i === 25 ? "Zeynep" : "Örnek " + (i+1), last_name: "Yılmaz", job_title: "İş güvenliği uzmanı",
    department: "Üretim ve kalite kontrol"
}));
const capa = {
    id: "00000000-0000-4000-8000-000000000099", company_id: company.id, user_id: user.id, org_id: profile.organization_id,
    non_conformity: "Koruyucu kapağın eksik olması", corrective_action: "Kapağı takın", root_cause: "Bakım",
    assigned_person: "Örnek Uzman", deadline: "2030-01-01", status: "Açık", priority: "Yüksek",
    created_at: "2025-01-01", updated_at: "2025-01-01"
};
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
                localStorage.setItem("isgvizyon-cookie-consent", "rejected");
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
                const list = resource === "companies" ? [company] : resource === "profiles" ? [profile] :
                    resource === "capa_records" ? [capa] :
                    resource === "employees" && url.searchParams.get("is_active") !== "eq.false" ?
                        employees.filter(e => !url.searchParams.has("or") || url.searchParams.get("or").includes(e.first_name)) : [];
                const offset = Number(url.searchParams.get("offset") || 0);
                const limit = Number(url.searchParams.get("limit") || list.length);
                const slice = list.slice(offset, offset+limit);
                const headers = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, HEAD, POST, OPTIONS", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range", "content-range": list.length ? offset+"-"+(offset+slice.length-1)+"/"+list.length : "*/0" };
                const data = request.headers().accept?.includes("object+json") ? (slice[0] || null) : slice;
                return route.fulfill({ status: request.method() === "OPTIONS" ? 204 : 200, headers, json: resource === "user" ? user : data });
            });
            const page = await ctx.newPage();
            page.on("pageerror", e => failures.push(e.message.slice(0, 160)));
            for (const [name, path] of Object.entries(paths)) {
                await page.setViewportSize({ width: 1440, height: 900 });
                await page.goto(base + path);
                const root = page.locator(name === "components" ? "main" : ".app-page-surface:visible");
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
                    await root.getByText(company.name, { exact: true }).first().waitFor({ timeout: 7000 });
                if (name === "capa") await root.locator("article").getByText(capa.non_conformity).waitFor({timeout:8000});
                if (name === "employees") await root.getByText("Örnek 1 Yılmaz", {exact:true}).waitFor({timeout:8000});
                for (const width of [1440, 390]) {
                    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
                    await page.waitForTimeout(250);
                    const shot = name + "-" + theme + "-" + width;
                    await page.screenshot({ path: folder + "/" + shot + ".png", animations: "disabled" });
                    const result = await root.evaluate(el => {
                        const html = document.documentElement;
                        const measure = () => ({
                            width: html.scrollWidth, surface: el.scrollWidth, available: el.clientWidth,
                            clipped: [...el.querySelectorAll("button, .ui-number, h1")].filter(node =>
                                node.clientWidth && node.scrollWidth > node.clientWidth + 2 && !node.closest(".corp-table-scroll")
                            ).map(node => node.textContent.slice(0,40)).slice(0,5)
                        });
                        const normal = measure();
                        html.style.fontSize = "200%";
                        const enlarged = measure();
                        html.style.fontSize = "";
                        const contrast = (a,b) => {
                            const luminance = c => c.match(/[\d.]+/g).slice(0,3).map(x => x/255)
                                .map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4)
                                .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
                            const l = [luminance(a),luminance(b)].sort((x,y)=>x-y);
                            return Number(((l[1]+.05)/(l[0]+.05)).toFixed(2));
                        };
                        const actions = [...el.querySelectorAll("button.ui-action:not(:disabled)")].filter(n=>n.clientWidth)
                            .map(n=>getComputedStyle(n)).map(s=>contrast(s.color,s.backgroundColor));
                        return {normal,enlarged,actions,theme:html.className};
                    });
                    rows.push({shot,...result});
                    console.log(shot,JSON.stringify(result));
                    if (phase === "after") {
                        if(result.theme !== theme || result.actions.some(c=>c<4.5)) failures.push(shot+" theme/contrast");
                        for(const m of [result.normal,result.enlarged]) {
                            if(m.width>width+1 || m.surface>m.available+1 || m.clipped.length) failures.push(shot+" "+JSON.stringify(m));
                        }
                    }
                    if (name === "components") {
                        const trigger = page.getByRole("button",{name:"Önizle"});
                        await trigger.focus();
                        await page.keyboard.press("Enter");
                        await page.getByRole("dialog").waitFor();
                        await page.getByRole("button",{name:"Kapat"}).waitFor();
                        assert.ok(await page.getByRole("dialog").evaluate(el=>el.contains(document.activeElement)));
                        await page.screenshot({path:folder+"/dialog-"+theme+"-"+width+".png", animations:"disabled"});
                        await page.keyboard.press("Escape");
                        await page.getByRole("dialog").waitFor({state:"hidden"});
                        assert.ok(await trigger.evaluate(el=>document.activeElement===el));
                        await page.getByRole("button",{name:"Kaydet",exact:true}).click();
                        const toast = page.locator("[data-sonner-toast]").last();
                        await toast.waitFor();
                        await page.screenshot({path:folder+"/toast-"+theme+"-"+width+".png", animations:"disabled"});
                        assert.ok(await page.getByRole("button",{name:"Gönder"}).isDisabled());
                        assert.ok(await page.locator('button[aria-busy="true"]').isDisabled());
                        const field = page.locator("#owner");
                        assert.equal(await field.getAttribute("aria-invalid"),"true");
                        assert.equal(await field.getAttribute("aria-describedby"),"owner-error");
                        await page.locator("#company").fill("İş Sağlığı ve Güvenliği Eğitim ve Danışmanlık Hizmetleri");
                        assert.ok((await page.locator("#company").inputValue()).includes("Danışmanlık"));
                        await page.getByRole("tab",{name:"Liste"}).click();
                        await page.getByRole("link",{name:"2",exact:true}).click();
                        await page.getByText("Deneme Lojistik").waitFor();
                        await page.getByRole("tab",{name:"Form"}).click();

                    }
                }
                if (name === "capa") {
                    const record = root.locator("article").first();
                    await record.getByText("Açık",{exact:false}).first().waitFor();
                    await record.getByText("Yüksek",{exact:false}).first().waitFor();
                    await record.getByRole("button",{name:"Detayı aç"}).click();
                    await page.getByRole("dialog").waitFor();
                    await page.keyboard.press("Escape");
                    await page.getByRole("dialog").waitFor({state:"hidden"});
                }
                if (name === "employees") {
                    const next = root.getByRole("button",{name:"Sonraki",exact:true});
                    await next.click({timeout:5000});
                    await root.getByText("Zeynep Yılmaz",{exact:true}).waitFor({timeout:5000});
                    assert.ok(await next.isDisabled());
                    await root.getByPlaceholder("Ad, soyad, firma", {exact:false}).fill("Zeynep");
                    await root.getByText("1–1 / 1 kayıt",{exact:true}).waitFor({timeout:5000});
                    assert.ok(await root.getByRole("button",{name:"Önceki",exact:true}).isDisabled());
                    console.log("employee pagination and filter OK");
                    const trigger = root.getByRole("button",{name:"Yeni Çalışan Ekle"});
                    await trigger.click();
                    const dialog = page.getByRole("dialog",{name:"Yeni Çalışan Ekle"});
                    await dialog.waitFor();
                    assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));
                    await dialog.getByRole("button",{name:"Kaydet",exact:true}).click();
                    await page.getByText("Firma, ad, soyad ve görev alanları zorunludur.").waitFor({timeout:5000});
                    await page.keyboard.press("Escape");
                    await dialog.waitFor({state:"hidden"});
                    if (phase === "after") assert.ok(await trigger.evaluate(el=>document.activeElement===el));
                }
            }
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
