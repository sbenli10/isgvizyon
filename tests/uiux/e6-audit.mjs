import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
// Run from the repository root. No real credentials or remote requests.
process.env.VITE_SUPABASE_URL = "http://127.0.0.1:59991";
process.env.VITE_SUPABASE_ANON_KEY = "audit-only";
process.env.VITE_SENTRY_DSN = "";
const port = Number(process.env.E6_PORT || 5246);
const base = "http://127.0.0.1:"+port;
const phase = process.argv[2];
assert.ok(["before", "after"].includes(phase));
const folder = process.argv[3] ?? "node_modules/.e6-" + phase + "-" + Date.now();
assert.ok(!fs.existsSync(folder), "Use a clean audit output directory");
fs.mkdirSync(folder, { recursive: true });
const user = { id: "00000000-0000-4000-8000-000000000001", email: "uzman@example.test", role: "authenticated", aud: "authenticated", app_metadata: {}, user_metadata: { full_name: "Örnek Çağrı İpek Yıldırım" } };
const profile = { ...user, role: "inspector", name: "Örnek Çağrı İpek Yıldırım", full_name: "Örnek Çağrı İpek Yıldırım", is_active: true, organization_id: "00000000-0000-4000-8000-000000000002" };
const company = { name: "Örnek Çelik Üretim ve Endüstriyel Güvenlik Hizmetleri", id: "00000000-0000-4000-8000-000000000003", is_active: true, employee_count: 1248, hazard_class: "Çok Tehlikeli", created_at: "2025-01-01", user_id: user.id, organization_id: profile.organization_id };


const widths = [320,360,390,768,1024,1366,1440,1920];
const routes = [
  "assignment-letters",
  "egitim-katilimi",
  "isbasi-oryantasyon-egitim-tutanagi",
  "acil-durum-tatbikat-tutanagi",
  "tespit-oneri-defteri",
  "ceza-teblig-tutanagi",
  "incidents",
  "incident-reports",
  "risk-assessments",
  "risk-assessments/:id",
  "risk-wizard",
  "findings",
  "findings/:id",
  "inspections",
  "form-builder",
  "capa",
  "board-meetings",
  "board-meetings/new",
  "board-meetings/:id",
  "board-meetings/:id/edit",
  "board-meetings/guide",
  "adep-wizard",
  "adep-plans",
  "adep-list",
  "adep-plans/new",
  "adep-plans/:id",
  "adep-plans/:id/edit",
  "annual-plans",
  "ppe-management",
  "periodic-controls",
  "periodic-controls/guide",
  "health-surveillance",
  "safety-library",
  "safety-library/guide",
  "nace-query",
  "nace-query/sectors",
  "myk-zorunluluk-sorgula",
  "myk-sorgula",
  "is-ilanlari"
];
const results = [];
const errors = [];
const days = offset => new Date(Date.now()+offset*86400000).toLocaleDateString("sv-SE");
const rows = (n,fields={})=>Array.from({length:n},(_,i)=>({id:"00000000-0000-4000-8000-"+String(50+i).padStart(12,"0"),user_id:user.id,company_id:company.id,created_at:days(-i),...fields}));
const fixtures = {
    companies:[company,...rows(26,{organization_id:profile.organization_id,is_active:true,hazard_class:"Az Tehlikeli",employee_count:4}).map((r,i)=>({...r,name:"Zeta Firma "+i}))],
    profiles:[{...profile,role:process.env.E6_VIEWER?"viewer":"inspector"}],
    adep_plans:[{id:company.id,user_id:user.id,plan_name:"Örnek acil durum planı",company_name:company.name,hazard_class:"Tehlikeli",status:"draft",employee_count:12,is_deleted:false,created_at:days(0),updated_at:days(0),plan_data:{}}],
    board_meetings:[{id:company.id,company_id:company.id,company,user_id:user.id,meeting_date:"2026-01-12",meeting_number:"Kurul 01",status:"draft",president_name:"Örnek Başkan"}],
    findings:[{id:company.id,user_id:user.id,description:"Örnek kontrol",is_resolved:false,priority:"Orta",created_at:days(0)},...rows(25,{is_resolved:false,priority:"Orta"}).map((r,i)=>({...r,description:"Bulgu "+(i+1),due_date:i===0?days(0):i===1?days(-1):null}))],
    employees:rows(26,{is_active:true,first_name:"Örnek",last_name:"Çalışan",job_title:"Uzman",tc_number:null}).map((r,i)=>({...r,first_name:i===25?"Zeynep":"Örnek "+(i+1)})),
};
async function run(browser,theme){
    const ctx = await browser.newContext({colorScheme:theme,serviceWorkers:"block",reducedMotion:"reduce",locale:"tr-TR",viewport:{width:1440,height:900}});
    await ctx.addInitScript(({user,theme})=>{
        Object.defineProperty(navigator,"hardwareConcurrency",{value:8});
        Object.defineProperty(navigator,"deviceMemory",{value:8});
        localStorage.setItem("denetron-theme",theme);
        localStorage.setItem("sb-127-auth-token",JSON.stringify({user,access_token:"synthetic",refresh_token:"synthetic",expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer"}));
        localStorage.setItem("isgvizyon-cookie-consent","rejected");
    },{user,theme});
    const overview={planCode:"osgb",status:"active",entitlements:process.env.E6_LOCKED?[]:[{featureKey:"form_builder.access",allowed:true,isEnabled:true}],plans:[]};

    await ctx.route("**/*",route=>{
        const request=route.request(),url=new URL(request.url());
        if(url.origin===base) return route.continue();
        if(url.origin!=="http://127.0.0.1:59991") return route.abort();
        const table=url.pathname.split("/").pop();
        const params=url.searchParams;

        let list=fixtures[table]??[];
        if(table==="findings" && new URL(page.url()).pathname==="/capa" && !process.env.E6_STRESS) list=list.slice(0,2);
        const failed=process.env.E6_ERROR && ["findings","inspections"].includes(table);
        for(const [key,value] of params) {
            if(value.startsWith("ilike.")) list=list.filter(row=>String(row[key]).includes(value.split("%")[1]));
            if(key==="or") list=list.filter(row=>(row.name||row.first_name||"").includes(value.split("ilike.%")[1]?.split("%")[0]||""));
            if(value.startsWith("eq.")) list=list.filter(row=>String(row[key])===value.slice(3));
            if(value.startsWith("in.(")) list=list.filter(row=>value.includes(row[key]));
        }
        const count=list.length;
        const offset=Number(params.get("offset")||0);
        list=list.slice(offset,offset+Number(params.get("limit")||count));
        const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET, HEAD, POST, OPTIONS","access-control-allow-headers":"*","access-control-expose-headers":"content-range","content-range":count?"0-"+(list.length-1)+"/"+count:"*/0"};
        const data=request.headers().accept?.includes("object+json")?(list[0]||null):list;
        return route.fulfill({status:request.method()==="OPTIONS"?204:failed?500:200,headers,json:failed?{message:"Fixture unavailable"}:table==="user"?user:table==="get_my_billing_overview"?overview:data});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(6500);
    page.on("pageerror",e=>errors.push(e.message));
    const root=page.locator(".app-page-surface");
    const shot=name=>page.screenshot({path:folder+"/"+name+"-"+theme+".png",animations:"disabled"});

    const selected = process.argv.slice(4);
    for(const name of selected.length ? selected : routes){
        const path = name.replace(":id",company.id);
        const file = name.replaceAll("/","-").replace(":id","detail").replace(/\?(?:form|tab|companyId)=/,"-");
        const result = {name,theme};
        results.push(result);
        try {
            await page.setViewportSize({width:1440,height:900});
            await page.goto(base+"/"+path,{waitUntil:"domcontentloaded",timeout:30000});
            await root.waitFor({timeout:12000});
            const consent=page.getByRole("button",{name:"Reddet",exact:true});
            if(await consent.count()) await consent.first().click();
            await page.waitForLoadState("networkidle",{timeout:12000});
            if(phase==="after" && !process.env.E6_ERROR && !process.env.E6_LOCKED) await root.locator(name.startsWith("profile?")?".record-directory":".ohs-page").waitFor();
            await page.evaluate(()=>document.fonts.ready);
            result.path = new URL(page.url()).pathname;
            result.title = (await root.innerText()).slice(0,100);
            result.surface = await root.locator(name.startsWith("profile?")?".record-directory":".ohs-page").count();
            result.widths=[];
            for(const width of process.env.E6_FAST?[390,1440]:widths){
                await page.setViewportSize({width,height:width<768?844:900});
                await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
                if(width===1440 || width===390) await shot(file+"-"+width);
                const measure=()=>root.evaluate(el=>[document.documentElement.scrollWidth,el.scrollWidth-el.clientWidth]);
                const normal=await measure();
                await page.evaluate(()=>document.documentElement.style.fontSize="200%");
                const enlarged=await measure();
                await page.evaluate(()=>{document.documentElement.style.fontSize="";window.scrollTo(0,0)});
                result.widths.push({width,normal,enlarged});
            }
            if(phase==="after" && name==="risk-wizard"){
                const method=root.getByLabel("Risk Değerlendirme Yöntemi");
                for(const choice of ["5x5 Matris","Fine-Kinney"]){
                    await method.click();
                    await page.getByRole("option",{name:choice,exact:true}).click();
                    assert.equal(await method.innerText(),choice);
                }
                result.interactions="method selection";
            }
            if(phase==="after" && name==="capa"){
                await root.getByText("Termin tanımlanmadı").first().waitFor();
                await root.getByText("Bugün kapanmalı").first().waitFor();
                if(process.env.E6_STRESS) await root.getByText("1 gündür gecikmiş").first().waitFor();
                const details=root.locator("article details").first();
                await details.locator("summary").click();
                await details.getByText("Kapanış kanıtı",{exact:true}).waitFor();
                await details.locator("summary").click();
                await root.getByLabel("Kayıt ara").fill("Örnek kontrol");
                await root.getByRole("heading",{name:"Örnek kontrol",exact:true}).waitFor();
                assert.equal(await root.locator("article").count(),1);
                result.interactions="DÖF filter, dates, details";
            }
            if(phase==="after" && name==="findings" && !process.env.E6_ERROR){
                await root.getByRole("button",{name:"Sonraki",exact:true}).click();
                await root.getByText("Bulgu 25",{exact:true}).waitFor();
                await root.getByRole("button",{name:"Önceki",exact:true}).click();
                await root.getByLabel("Bulgu ara").fill("Örnek");
                await root.getByText("1 bulgu",{exact:true}).waitFor();
                await root.getByText("Örnek kontrol",{exact:true}).click();
                await root.getByText("Gerekli aksiyon",{exact:true}).waitFor();
                result.interactions="pagination, search, detail";
            }
            if(phase==="after" && name==="inspections" && !process.env.E6_ERROR){
                const trigger=root.getByRole("button",{name:"Yeni Denetim",exact:true});
                await trigger.click();
                const dialog=page.getByRole("dialog");
                await dialog.waitFor();
                await dialog.getByRole("button",{name:"Denetim Oluştur",exact:true}).click();
                await dialog.waitFor();
                await page.keyboard.press("Escape");
                await dialog.waitFor({state:"hidden"});
                await trigger.and(page.locator(":focus")).waitFor();
                for(const [field,value] of [["Olasılık","10"],["Şiddet","7"],["Frekans","1"]]){
                    await root.getByRole("combobox",{name:field,exact:true}).click();
                    await page.getByRole("option",{name:new RegExp("^"+value+" —")}).click();
                }
                await root.getByText("70.0",{exact:true}).waitFor();
                await root.getByText(/Önemli$/).first().waitFor();
                await shot("fine-kinney");
                await root.getByRole("button",{name:"Sıfırla"}).click();
                await root.getByText("70.0",{exact:true}).waitFor({state:"hidden"});
                await root.getByRole("button",{name:"Taslak",exact:true}).click();
                assert.equal(await root.getByRole("button",{name:"Taslak",exact:true}).getAttribute("aria-pressed"),"true");
                result.interactions = "dialog, focus, validation, fine-kinney, reset, filter";
            }
            if(process.env.E6_ERROR) await root.getByText(/yüklenemedi/).first().waitFor();
            if(name==="form-builder" && process.env.E6_LOCKED) assert.equal(result.surface,0);
            if(phase==="after" && name==="form-builder" && !process.env.E6_LOCKED) assert.equal(result.surface,1);
            if(phase==="after" && name==="periodic-controls"){
                const download = page.waitForEvent("download",{timeout:15000});
                await root.getByRole("button",{name:"Şablon indir"}).click();
                const file=await download;
                assert.match(file.suggestedFilename(),/\.xlsx$/i);
                assert.ok((await fs.promises.stat(await file.path())).size>0);
                result.interactions="Excel template";
            }
            if(phase==="after" && name==="board-meetings/:id"){
                const wait=page.waitForEvent("download",{timeout:20000});
                await root.getByRole("button",{name:"PDF İndir",exact:true}).first().click();
                const pdf=await wait;
                assert.equal((await fs.promises.readFile(await pdf.path())).subarray(0,4).toString(),"%PDF");
                result.interactions="PDF";
            }
            if(phase==="after" && name==="profile?tab=documents"){
                const search=root.getByLabel("Firma veya evrak türü ara");
                await search.fill("Risk Analizi");
                await root.getByRole("columnheader",{name:"Risk Analizi"}).waitFor();
                assert.equal(await root.getByRole("columnheader").count(),2);
                await search.fill("Örnek Çelik");
                await root.getByText(company.name,{exact:true}).first().waitFor();
                assert.equal(await root.getByRole("row").count(),2);
                result.interactions="document type and company filter";
            }
            if(phase==="after" && name==="incidents" && process.env.E6_VIEWER) {
                await root.getByText("Görüntüleme yetkisi",{exact:true}).waitFor();
                assert.ok(await root.getByRole("button",{name:"Yeni Kayıt",exact:true}).isDisabled());
            }
            if(phase==="after" && !process.env.E6_LOCKED && !process.env.E6_ERROR) assert.equal(result.surface,1);
            const overflow=result.widths.filter(x=>Math.max(x.normal[0],x.enlarged[0])>x.width+1).map(x=>x.width);
            console.log(name, theme, result.surface, result.title.slice(0,45).replaceAll("\n"," "),overflow.join(","));
        } catch(e) {
            result.error=e.message.slice(0,250);
            console.log(name,result.error);
        }
    }
    await ctx.close();
}
async function main(){
    const vite=await import("vite");
    const server=await vite.createServer({root:phase==="before"?"../industrial-pro":".",server:{host:"127.0.0.1",port,strictPort:true},logLevel:"error"});
    await server.listen();
    let browser;
    try{
        browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking"]});
        for(const theme of phase==="before"||process.env.E6_FAST?["light"]:["light","dark"]) await run(browser,theme);

        assert.deepEqual(errors,[]);
        assert.ok(results.every(r=>!r.error));
        if(phase==="after") assert.ok(results.every(r=>r.widths.every(x=>Math.max(x.normal[0],x.enlarged[0])<=x.width+1)));
    } finally {
        fs.writeFileSync(folder+"/measurements.json",JSON.stringify(results,null,2));
        await browser?.close();
        await server.close();
    }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
