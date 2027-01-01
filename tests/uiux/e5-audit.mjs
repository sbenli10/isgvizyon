import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
// Run from the repository root. No real credentials or remote requests.
process.env.VITE_SUPABASE_URL = "http://127.0.0.1:59991";
process.env.VITE_SUPABASE_ANON_KEY = "audit-only";
process.env.VITE_SENTRY_DSN = "";
const base = "http://127.0.0.1:5242";
const phase = process.argv[2];
assert.ok(["before", "after"].includes(phase));
const folder = process.argv[3] ?? "node_modules/.e5-" + phase + "-" + Date.now();
assert.ok(!fs.existsSync(folder), "Use a clean audit output directory");
fs.mkdirSync(folder, { recursive: true });
const user = { id: "00000000-0000-4000-8000-000000000001", email: "uzman@example.test", role: "authenticated", aud: "authenticated", app_metadata: {}, user_metadata: { full_name: "Örnek Çağrı İpek Yıldırım" } };
const profile = { ...user, role: "inspector", name: "Örnek Çağrı İpek Yıldırım", full_name: "Örnek Çağrı İpek Yıldırım", is_active: true, organization_id: "00000000-0000-4000-8000-000000000002" };
const company = { name: "Örnek Çelik Üretim ve Endüstriyel Güvenlik Hizmetleri", id: "00000000-0000-4000-8000-000000000003", is_active: true, employee_count: 1248, hazard_class: "Çok Tehlikeli", created_at: "2025-01-01", user_id: user.id, organization_id: profile.organization_id };


const widths = [320,360,390,768,1024,1366,1440,1920];
const results = [];
const errors = [];
const days = offset => new Date(Date.now()+offset*86400000).toLocaleDateString("sv-SE");
const rows = (n,fields={})=>Array.from({length:n},(_,i)=>({id:"00000000-0000-4000-8000-"+String(50+i).padStart(12,"0"),user_id:user.id,company_id:company.id,created_at:days(-i),...fields}));
const fixtures = {
    companies:[company,...rows(26,{organization_id:profile.organization_id,is_active:true,hazard_class:"Az Tehlikeli",employee_count:4}).map((r,i)=>({...r,name:"Zeta Firma "+i}))],
    profiles:[profile],
    employees:rows(26,{is_active:true,first_name:"Örnek",last_name:"Çalışan",job_title:"Uzman",tc_number:"00000000000"}).map((r,i)=>({...r,first_name:i===25?"Zeynep":"Örnek "+(i+1)})),
};
async function run(browser,theme,mode="full"){
    const ctx = await browser.newContext({colorScheme:theme,serviceWorkers:"block",reducedMotion:"reduce",locale:"tr-TR",viewport:{width:1440,height:900}});
    await ctx.addInitScript(({user,theme})=>{
        Object.defineProperty(navigator,"hardwareConcurrency",{value:8});
        Object.defineProperty(navigator,"deviceMemory",{value:8});
        localStorage.setItem("denetron-theme",theme);
        localStorage.setItem("sb-127-auth-token",JSON.stringify({user,access_token:"synthetic",refresh_token:"synthetic",expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer"}));
        localStorage.setItem("isgvizyon-cookie-consent","rejected");
    },{user,theme});
    const overview={planCode:"osgb",status:"active",entitlements:[],plans:[]};
    const requests=[];
    await ctx.route("**/*",route=>{
        const request=route.request(),url=new URL(request.url());
        if(url.origin===base) return route.continue();
        if(url.origin!=="http://127.0.0.1:59991") return route.abort();
        const table=url.pathname.split("/").pop();
        const params=url.searchParams;
        requests.push([table,request.method(),url.search]);
        let list=fixtures[table]??[];
        if(mode==="empty" && table!=="profiles") list=[];
        if(mode==="mismatch" && table!=="profiles") list=table==="osgb_company_employees"?rows(2,{organization_id:profile.organization_id}):[];
        const failed=mode==="error" && ["companies","employees"].includes(table);
        for(const [key,value] of params) {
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
    for(const name of ["companies","employees"]){
        await page.setViewportSize({width:1440,height:900});
        await page.goto(base+"/"+name,{waitUntil:"domcontentloaded",timeout:30000});
        await root.locator("h1").first().waitFor({timeout:25000});
        const consent=page.getByRole("button",{name:"Reddet",exact:true});
        if(await consent.count()) await consent.first().click();
        await consent.first().waitFor({state:"hidden"});
        await page.evaluate(()=>document.fonts.ready);
        if(mode==="full") {
            await root.getByText(company.name,{exact:true}).first().waitFor({timeout:12000});
            if(name==="companies") {
                await root.locator("[data-company-row],[data-company-card]").first().waitFor();
            }
        }
        else {
            await root.getByText(/yüklenemedi/).first().waitFor();
            await shot(name+"-"+mode);
            continue;
        }
        for(const width of widths){
            await page.setViewportSize({width,height:width<768?844:900});
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            await shot(name+"-"+width);
            const measure=()=>root.evaluate(el=>({document:document.documentElement.scrollWidth,width:el.clientWidth,content:el.scrollWidth,bar:document.querySelector('[aria-label="Mobil alt navigasyon"]')?.offsetHeight||0}));
            const normal=await measure();
            await page.evaluate(()=>document.documentElement.style.fontSize="200%");
            const enlarged=await measure();
            results.push({name,theme,width,normal,enlarged});
            if(phase==="after") assert.ok(normal.document<=width+1 && enlarged.document<=width+1);
            console.log(name,theme,width,normal.document,enlarged.document,enlarged.content-enlarged.width);
            await page.evaluate(()=>{document.documentElement.style.fontSize="";window.scrollTo(0,0);});
        }
        await page.setViewportSize({width:1440,height:900});
        const click=async text=>root.getByRole("button",{name:text,exact:true}).first().click();
        const dialog=page.getByRole("dialog");
        const close=async()=>{await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});};
        if(name==="companies"){
            if (phase==="after") {
                await click("Tablo");
                await root.locator("[data-company-row]").first().waitFor();
                await shot("company-table");
            }
            const detailTrigger = root.getByRole("button",{name:/Görüntüle|firmasını görüntüle/i}).first();
            await detailTrigger.click();
            await dialog.waitFor();
            await shot("company-detail");
            if(phase==="after"){await page.setViewportSize({width:390,height:844});await shot("company-detail-mobile");await page.setViewportSize({width:1440,height:900});}
            await close();
            if(phase==="after") {
                await detailTrigger.and(page.locator(":focus")).waitFor();
            }
            await root.getByRole("button",{name:/firmasını düzenle/}).first().click();
            await root.getByText("Firma Düzenle",{exact:true}).first().waitFor();
            await shot("company-edit");
            await click("Listeye Dön");
            if (phase==="after") page.once("dialog",d=>d.accept());
            await click(phase==="before"?"Firma Sihirbazı":"Yeni Firma");
            await root.getByText("Firma Düzenle",{exact:true}).or(root.getByText("Yeni Firma Ekle",{exact:true})).first().waitFor();
            await shot("company-create");
            if(phase==="after"){await page.setViewportSize({width:390,height:844});await shot("company-create-mobile");await page.setViewportSize({width:1440,height:900});}
            await click("Toplu Aktarım");
            await shot("company-import");
            await click("Firma Listesi");
            await root.getByRole("button",{name:/Çok Tehlikeli/}).first().click();
            await root.locator("[data-company-row],[data-company-card]").first().waitFor();
            await shot("company-filter");
            await click("Kartlar");
            await root.locator("[data-company-card]").first().waitFor();
            await shot("company-cards");
            if(phase==="after") {await click("Filtreleri temizle");await root.getByLabel("Firma ara").fill("Zeta");await root.getByText("Zeta Firma 0",{exact:true}).first().waitFor();}
        } else {
            if(phase==="after") {
                await click("Aktarım");
                await page.getByRole("menuitem",{name:"Excel ile Ekle"}).waitFor();
                await shot("employee-transfer");
                await page.keyboard.press("Escape");
            }
            await click("Yeni Çalışan Ekle");
            await dialog.waitFor();
            await shot("employee-create");
            if(phase==="after"){
                await page.setViewportSize({width:390,height:844});
                await shot("employee-create-mobile");
                await page.setViewportSize({width:1440,height:900});
                await dialog.getByRole("button",{name:"Kaydet",exact:true}).click();
                await dialog.waitFor();
            }
            await close();
            if(phase==="after") {
                await root.getByRole("button",{name:"Yeni Çalışan Ekle",exact:true}).and(page.locator(":focus")).waitFor();
                await click("Sonraki");
                await root.getByText("Zeynep Çalışan",{exact:true}).first().waitFor();
                await shot("employee-page2");
                await click("Önceki");
                await root.getByText("Örnek 1 Çalışan",{exact:true}).first().waitFor();
                await root.getByLabel("Çalışan ara").fill("Zeynep");
                await root.getByText("Zeynep Çalışan",{exact:true}).first().waitFor();
                await shot("employee-filter");
                await click("Filtreleri temizle");
            }
            await root.getByText("Örnek 1 Çalışan",{exact:true}).first().click();
            await root.getByText("TC Kimlik No",{exact:true}).waitFor();
            await shot("employee-detail");
            if(phase==="after"){await page.setViewportSize({width:390,height:844});await shot("employee-detail-mobile");await page.setViewportSize({width:1440,height:900});}
            if(phase==="after") {
                assert.ok(!(await page.locator("body").innerText()).includes("00000000000"));
                await page.goto(base+"/profile?tab=employees");
                await root.getByRole("button",{name:/kaydını düzenle/}).first().click();
                await dialog.waitFor();
                await shot("employee-edit");
                await page.setViewportSize({width:390,height:844});await shot("employee-edit-mobile");
                await close();
            }
        }
    }
    results.push({theme,mode,requests});
    await ctx.close();
}
async function main(){
    const vite=await import("vite");
    const server=await vite.createServer({server:{host:"127.0.0.1",port:5242,strictPort:true},logLevel:"error"});
    await server.listen();
    let browser;
    try{
        browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking"]});
        for(const theme of ["light","dark"]) await run(browser,theme);
        if(phase==="after") for(const mode of ["error"]) await run(browser,"light",mode);
        assert.deepEqual(errors,[]);
    } finally {
        fs.writeFileSync(folder+"/measurements.json",JSON.stringify(results,null,2));
        await browser?.close();
        await server.close();
    }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
