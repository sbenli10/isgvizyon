import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
// Run from the repository root. No real credentials or remote requests.
process.env.VITE_SUPABASE_URL = "http://127.0.0.1:59991";
process.env.VITE_SUPABASE_ANON_KEY = "audit-only";
process.env.VITE_SENTRY_DSN = "";
const base = "http://127.0.0.1:5240";
const phase = process.argv[2];
assert.ok(["before", "after"].includes(phase));
const folder = process.argv[3] ?? "node_modules/.e3-" + phase + "-" + Date.now();
assert.ok(!fs.existsSync(folder), "Use a clean audit output directory");
fs.mkdirSync(folder, { recursive: true });
const user = { id: "00000000-0000-4000-8000-000000000001", email: "uzman@example.test", role: "authenticated", aud: "authenticated", app_metadata: {}, user_metadata: { full_name: "Örnek Uzman" } };
const profile = { ...user, role: "inspector", name: "Örnek Uzman", full_name: "Örnek Uzman", is_active: true, organization_id: "00000000-0000-4000-8000-000000000002" };
const company = { name: "Örnek Çelik Üretim", id: "00000000-0000-4000-8000-000000000003", is_active: true, employee_count: 1248, hazard_class: "Çok Tehlikeli", created_at: "2025-01-01", user_id: user.id, organization_id: profile.organization_id };

const notice = {id:"00000000-0000-4000-8000-000000000009", user_id:user.id, title:"Örnek denetim", message:"Kontrol listesi güncellendi", action_url:"/inspections", action_label:"Denetimler", created_at:new Date().toISOString(), type:"info", priority:"normal", is_read:false};
const widths = [320,360,390,768,1024,1366,1440,1920];
const results = [];
const errors = [];
const run = async (browser, theme, planCode, admin=false) => {
    const ctx = await browser.newContext({colorScheme: theme === "light" ? "light" : "dark", serviceWorkers:"block", reducedMotion:"reduce", locale:"tr-TR", viewport:{width:1440,height:900}});
    await ctx.addInitScript(({user,theme,admin}) => {
        localStorage.setItem("denetron-theme", theme);
        localStorage.setItem("sb-127-auth-token", JSON.stringify({user,access_token:"synthetic",refresh_token:"synthetic",expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer"}));
        localStorage.setItem("isgvizyon-cookie-consent","rejected");
        if (admin) sessionStorage.setItem("isgvizyon-platform-admin-session","active");
    },{user,theme,admin});
    const entitlements = ["bulk_capa.access","blueprint_analyzer.access","certificates.monthly"].map(featureKey=>({featureKey,allowed:planCode!=="free",isEnabled:planCode!=="free"}));
    const overview = {planCode,status:"active",entitlements,plans:[]};
    const account = {...profile,role:admin?"admin":planCode==="free"?"viewer":"inspector",is_platform_admin:admin};
    let markRequests = 0;
    const notices = planCode==="free"?[]:[{...notice}];
    await ctx.route("**/*",route=>{
        const request=route.request(), url=new URL(request.url());
        if(url.origin===base) return route.continue();
        if(url.origin!=="http://127.0.0.1:59991") return route.abort();
        const resource=url.pathname.split("/").pop();
        if(resource==="notifications" && request.method()==="PATCH") { markRequests++; notices.forEach(n=>n.is_read=true); }
        const list=resource==="companies"?[company]:resource==="profiles"?[account]:resource==="notifications"?notices:[];
        const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET, HEAD, POST, PATCH, OPTIONS","access-control-allow-headers":"*","access-control-expose-headers":"content-range","content-range":list.length?"0-"+(list.length-1)+"/"+list.length:"*/0"};
        const data=request.headers().accept?.includes("object+json")?(list[0]||null):list;
        return route.fulfill({status:request.method()==="OPTIONS"?204:200,headers,json:resource==="user"?user:resource==="get_my_billing_overview"?overview:data});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(5500);
    page.on("pageerror",e=>errors.push(e.message));
    const btn=name=>page.getByRole("button",{name,exact:true});
    const shot=async name=>page.screenshot({path:folder+"/"+theme+"-"+name+".png",animations:"disabled"});
    const nav=page.locator('[data-sidebar="sidebar"]');
    const header=page.locator("header:visible").first();
    const palette=page.getByRole("dialog",{name:"Modül ve sayfa ara"});
    const escape=async target=>{
        await page.keyboard.press("Escape");
        await target.waitFor({state:"hidden"});
    };
    await page.goto(base+"/dashboard",{waitUntil:"domcontentloaded",timeout:30000});
    await page.locator(".app-page-surface:visible h1").first().waitFor({timeout:22000});
    const decline=btn("Reddet");
    if(await decline.count()) await decline.first().click();
    await decline.first().waitFor({state:"hidden"});
    await page.evaluate(()=>document.fonts.ready);
    await nav.getByText(planCode==="osgb"?"OSGB Yönetimi":"Profilim",{exact:true}).first().waitFor();
    if(phase==="after") {
        await header.getByRole("button",{name:"Modül ve sayfa ara"}).waitFor();
        if (planCode==="free") await nav.getByText("İSGPratik Bot",{exact:true}).waitFor({state:"hidden"});
    }
    const links=await nav.locator("a").evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href")));
    results.push({theme,planCode,admin,links});
    console.log(theme,planCode,admin,links.length);
    if(theme==="system") {
        await shot(admin?"admin":"viewer");
        if(phase==="after"){
            assert.equal(await page.locator("html").getAttribute("class"),"dark");
            await header.getByRole("button",{name:"Modül ve sayfa ara"}).click();
            const search=palette.locator("input");
            await search.fill("Platform");
            assert.equal(await palette.getByRole("option").count(),admin?1:0);
            await search.fill("OSGB");
            assert.equal((await palette.getByRole("option").count())>0,planCode==="osgb");
            await search.fill("İSGPratik");
            assert.equal(await palette.getByRole("option").count(),planCode==="osgb"?1:0);
            await search.fill("DÖF Oluştur");
            assert.equal(await palette.getByRole("option").count(),planCode==="osgb"?1:0);
            await escape(palette);
            await btn("Bildirimler").click();
            if(planCode==="free") await page.getByText("Henüz bildirim yok").waitFor();
            await escape(page.getByRole("dialog",{name:"Bildirim Merkezi"}));
            await btn("Tema").click();
            await page.getByRole("menuitemradio",{name:"Açık"}).click();
            await page.locator("html.light").waitFor();
            await btn("Tema").click();
            await page.getByRole("menuitemradio",{name:"Sistem"}).click();
            await page.locator("html.dark").waitFor();
        }
        return ctx.close();
    }
    for(const width of widths){
        await page.setViewportSize({width,height:width<768?844:900});
        if(width<768) await nav.waitFor({state:"hidden"});
        else await nav.waitFor();
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        if (phase==="after" && width>=768) {
            assert.equal(await nav.getByRole("button",{name:"OSGB Yönetimi alt menüsü"}).getAttribute("aria-expanded"),"false");
        }
        await shot(String(width));
        const measure=()=>page.evaluate(()=>{
            const h=document.querySelector("header");
            const bar=document.querySelector('[aria-label="Mobil alt navigasyon"]');
            const bounds=el=>el?Math.round(el.getBoundingClientRect().width):null;
            return {document:document.documentElement.scrollWidth,header:h.scrollWidth,available:h.clientWidth,sidebar:bounds(document.querySelector('[data-sidebar="sidebar"]')),bottom:bounds(bar),buttons:[...h.querySelectorAll("button")].filter(b=>b.offsetWidth).map(b=>b.offsetWidth)};
        });
        const normal=await measure();
        await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        const enlarged=await measure();
        console.log(width,normal.document,enlarged.header,enlarged.available);
        results.push({theme,width,normal,enlarged});
        if(phase==="after"){
            assert.ok(normal.document<=width+1,JSON.stringify({width,normal}));
            for(const stats of [normal,enlarged]) {
                assert.ok(stats.header<=stats.available+1,JSON.stringify({width,stats}));
                if(width<768) assert.ok(stats.bottom>0 && stats.buttons.every(n=>n>=44),JSON.stringify(stats));
            }
            await header.getByRole("button",{name:"Modül ve sayfa ara"}).click();
            await palette.waitFor();
            await escape(palette);
            assert.ok(await header.getByRole("button",{name:"Modül ve sayfa ara"}).evaluate(el=>el===document.activeElement));
        }
        await page.evaluate(()=>document.documentElement.style.fontSize="");
        if(width===390){
            const menu=phase==="before"?page.locator('[data-sidebar="trigger"]:visible'):btn("Menü");
            await menu.click();
            await nav.waitFor();
            await shot("drawer");
            if(phase==="after"){
                await nav.getByRole("button",{name:"OSGB Yönetimi alt menüsü"}).click();
                await nav.getByText("Personel Havuzu",{exact:true}).waitFor();
                await nav.locator("input").fill("kroki");
                await nav.getByText("Kroki Geçmişleri",{exact:true}).waitFor();
                await nav.locator("input").fill("egitim");
                await nav.getByText("Eğitim Katılımı",{exact:true}).waitFor();
            }
            await escape(nav);
            if(phase==="after"){
                await page.locator('[data-sidebar="mobile-trigger"]:focus').waitFor();
                await btn("Hızlı işlemler").click();
                await shot("quick");
                await page.getByRole("menuitem",{name:"DÖF Oluştur"}).waitFor();
                await escape(page.getByRole("menu"));
            }
        }
        if(width===1440){
            await nav.getByRole("button",{name:"Menüyü daralt"}).click();
            await nav.getByRole("button",{name:"Menüyü genişlet"}).waitFor();
            await shot("collapsed");
            if(phase==="after") {
                await nav.getByRole("button",{name:"OSGB Yönetimi",exact:true}).click();
                await page.getByText("Personel Havuzu",{exact:true}).waitFor();
                await escape(page.getByRole("dialog"));
            }
            await nav.getByRole("button",{name:"Menüyü genişlet"}).click();
            await btn("Bildirimler").click();
            await page.getByText(notice.title,{exact:true}).waitFor();
            await shot("notifications");
            await escape(phase==="after"?page.getByRole("dialog",{name:"Bildirim Merkezi"}):page.getByRole("menu"));
            if(phase==="after"){
                await btn("Hesap menüsü").click();
                await shot("account");
                await escape(page.getByRole("menu"));
                await page.keyboard.press(theme==="light"?"Control+k":"Meta+k");
                await palette.waitFor();
                await palette.locator("input").fill("dof");
                await palette.getByText("DÖF Yönetimi",{exact:true}).waitFor();
                await shot("palette");
                await escape(palette);
                const favorite=nav.getByRole("button",{name:"Profilim favorilere ekle"});
                await favorite.click();
                await nav.getByText("Sık Kullanılanlar").waitFor();
                assert.equal(await page.evaluate(()=>localStorage.getItem("isgvizyon-sidebar-favorites")),'["/profile"]');
                await nav.getByRole("button",{name:"Profilim favorilerden çıkar"}).first().click();
                await nav.getByText("Sık Kullanılanlar").waitFor({state:"hidden"});
            }
        }
    }
    if(phase==="after"){
        await page.setViewportSize({width:390,height:844});
        await page.getByRole("navigation",{name:"Mobil alt navigasyon"}).getByRole("link",{name:"Firmalar"}).click();
        await page.waitForURL("**/companies");
        await page.locator(".app-page-surface input:visible").first().focus();
        await page.getByRole("navigation",{name:"Mobil alt navigasyon"}).waitFor({state:"hidden"});
        await page.keyboard.press("Control+k");
        await palette.waitFor();
        await palette.locator("input").fill("dof");
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        await page.waitForURL("**/capa");
        await btn("Bildirimler").click();
        await btn("Okundu işaretle").click();
        await btn("Okundu işaretle").waitFor({state:"hidden"});
        assert.ok(markRequests>0);
        await page.getByText(notice.title,{exact:true}).click();
        await page.waitForURL("**/inspections");
    }
    await ctx.close();
};
async function main(){
    const vite=await import("vite");
    const server=await vite.createServer({server:{host:"127.0.0.1",port:5240,strictPort:true},logLevel:"error"});
    await server.listen();
    let browser;
    try{
        browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking"]});
        for(const theme of ["light","dark"]) await run(browser,theme,"osgb");
        await run(browser,"system","free");
        await run(browser,"system","osgb",true);
        assert.deepEqual(errors,[]);
    } finally {
        fs.writeFileSync(folder+"/measurements.json",JSON.stringify(results,null,2));
        await browser?.close();
        await server.close();
    }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
