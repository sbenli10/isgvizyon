import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
// Run from the repository root. No real credentials or remote requests.
process.env.VITE_SUPABASE_URL = "http://127.0.0.1:59991";
process.env.VITE_SUPABASE_ANON_KEY = "audit-only";
process.env.VITE_SENTRY_DSN = "";
const base = "http://127.0.0.1:5241";
const phase = process.argv[2];
assert.ok(["before", "after"].includes(phase));
const folder = process.argv[3] ?? "node_modules/.e4-" + phase + "-" + Date.now();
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
    companies:[company], profiles:[profile],
    employees:rows(3,{is_active:true,first_name:"Örnek",last_name:"Çalışan",job_title:"Uzman"}),
    company_visits:rows(1,{visit_date:days(0),visit_time:"09:30",visit_type:"Firma Ziyareti",status:"planned"}),
    company_documents:rows(4).map((row,i)=>({...row,valid_until:days([-3,5,50,50][i])})),
    saved_risk_items:rows(3), trainings:rows(2), reports:rows(4), periodic_controls:rows(2), board_meetings:rows(1,{status:"draft"}),
    capa_records:rows(2,{status:"Açık",priority:"Kritik",deadline:days(2),assigned_person:"Örnek Sorumlu",non_conformity:"Koruyucu kapak eksik"}),
    isgkatip_companies:[{...company,org_id:profile.organization_id,company_name:company.name,is_deleted:false,is_osgb_managed:true}],
    osgb_tasks:rows(1,{title:"Saha kontrolü",assigned_to:"Örnek Sorumlu",due_date:days(-1),status:"open",organization_id:profile.organization_id}),
};
async function run(browser,theme,mode="full"){
    const ctx = await browser.newContext({colorScheme:theme,serviceWorkers:"block",reducedMotion:"reduce",locale:"tr-TR",viewport:{width:1440,height:900}});
    await ctx.addInitScript(({user,theme})=>{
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
        const failed=mode==="error" && ["company_documents","saved_risk_items","capa_records"].includes(table);
        for(const [key,value] of params) {
            if(value.startsWith("eq.")) list=list.filter(row=>String(row[key])===value.slice(3));
            if(value.startsWith("in.(")) list=list.filter(row=>value.includes(row[key]));
        }
        const count=list.length;
        list=list.slice(0,Number(params.get("limit")||count));
        const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET, HEAD, POST, OPTIONS","access-control-allow-headers":"*","access-control-expose-headers":"content-range","content-range":count?"0-"+(list.length-1)+"/"+count:"*/0"};
        const data=request.headers().accept?.includes("object+json")?(list[0]||null):list;
        return route.fulfill({status:request.method()==="OPTIONS"?204:failed?500:200,headers,json:failed?{message:"Fixture unavailable"}:table==="user"?user:table==="get_my_billing_overview"?overview:data});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(6500);
    page.on("pageerror",e=>errors.push(e.message));
    const root=page.locator(".app-page-surface");
    const shot=name=>page.screenshot({path:folder+"/"+name+"-"+theme+".png",animations:"disabled"});
    for(const name of ["dashboard","profile"]){
        await page.setViewportSize({width:1440,height:900});
        await page.goto(base+"/"+name,{waitUntil:"domcontentloaded",timeout:30000});
        await root.locator("h1").first().waitFor({timeout:25000});
        const consent=page.getByRole("button",{name:"Reddet",exact:true});
        if(await consent.count()) await consent.first().click();
        await consent.first().waitFor({state:"hidden"});
        await page.evaluate(()=>document.fonts.ready);
        if(mode==="full") await root.getByText(company.name,{exact:true}).first().waitFor({timeout:12000});
        else {
            await root.locator('[aria-busy="false"]').first().waitFor();
            if(mode==="error") await root.getByText("Veri alınamadı",{exact:true}).first().waitFor();
            if(mode==="mismatch") await root.getByText(/firma sayısı/i).first().waitFor();
            if(mode==="empty") await root.getByText("0",{exact:true}).first().waitFor();
            await shot(name+"-"+mode);
            continue;
        }
        for(const width of widths){
            await page.setViewportSize({width,height:width<768?844:900});
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            await shot(name+"-"+width);
            const measure=()=>root.evaluate(el=>{
                const number=[...el.querySelectorAll(".ui-number")];
                const clipped=number.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent);
                const bar=document.querySelector('[aria-label="Mobil alt navigasyon"]');
                const header=el.querySelector("h1");
                const rgb=val=>val.match(/[0-9.]+/g).slice(0,3).map(n=>+n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
                const contrast=node=>{
                    const fg=rgb(getComputedStyle(node).color);
                    let bg=node;
                    while(bg && getComputedStyle(bg).backgroundColor==="rgba(0, 0, 0, 0)") bg=bg.parentElement;
                    const l=bg?rgb(getComputedStyle(bg).backgroundColor):1;
                    return +((Math.max(fg,l)+.05)/(Math.min(fg,l)+.05)).toFixed(2);
                };
                return {document:document.documentElement.scrollWidth,width:el.clientWidth,content:el.scrollWidth,clipped,bar:bar?.offsetHeight??0,contrast:[header,...number].map(contrast),reduced:matchMedia("(prefers-reduced-motion: reduce)").matches};
            });
            const normal=await measure();
            if(phase==="after" && width===1440) assert.equal(await root.locator(".operation-metrics").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),4);
            await page.evaluate(()=>document.documentElement.style.fontSize="200%");
            const enlarged=await measure();
            results.push({name,theme,width,normal,enlarged});
            console.log(name,theme,width,normal.document,enlarged.document,enlarged.clipped.join(","));
            if(phase==="after"){
                for(const item of [normal,enlarged]){
                    assert.ok(item.document<=width+1 && item.content<=item.width+1 && !item.clipped.length,JSON.stringify(item));
                    assert.ok(item.reduced && item.contrast.every(n=>n>=4.5),JSON.stringify(item));
                    if(width<768) assert.ok(item.bar>0);
                }
                if(name==="dashboard") {
                    const trigger=root.getByRole("button",{name:"Firma Ziyareti Bildir",exact:true});
                    await trigger.click();
                    const dialog=page.getByRole("dialog");
                    await dialog.waitFor();
                    await page.keyboard.press("Escape");
                    await dialog.waitFor({state:"hidden"});
                    await root.locator("button:focus").filter({hasText:"Firma Ziyareti Bildir"}).waitFor();
                } else {
                    const tabs=root.getByRole("navigation",{name:"Profil sekmeleri"});
                    if(await tabs.locator("select").isVisible()) assert.equal(await tabs.locator("option").count(),12);
                    else assert.equal(await tabs.getByRole("button").count(),12);
                }
            }
            await page.evaluate(()=>{document.documentElement.style.fontSize="";window.scrollTo(0,0);});
        }
        if(phase==="after" && name==="profile"){
            const tabs=root.getByRole("navigation",{name:"Profil sekmeleri"});
            await page.setViewportSize({width:390,height:844});
            await tabs.locator("select").selectOption("companies");
            await page.waitForURL("**/profile?tab=companies");
            await tabs.locator("select").selectOption("overview");
            await page.waitForURL("**/profile");
            await page.setViewportSize({width:1440,height:900});
            await tabs.getByRole("button",{name:"Genel Bakış"}).focus();
            await page.keyboard.press("Tab");
            assert.ok(await tabs.getByRole("button",{name:"Firmalar",exact:true}).evaluate(n=>n.matches(":focus-visible")));
            await page.keyboard.press("Enter");
            await page.waitForURL("**/profile?tab=companies");
        }
    }
    results.push({theme,mode,requests});
    await ctx.close();
}
async function main(){
    const vite=await import("vite");
    const server=await vite.createServer({server:{host:"127.0.0.1",port:5241,strictPort:true},logLevel:"error"});
    await server.listen();
    let browser;
    try{
        browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking"]});
        for(const theme of ["light","dark"]) await run(browser,theme);
        if(phase==="after") for(const mode of ["empty","mismatch","error"]) await run(browser,"light",mode);
        assert.deepEqual(errors,[]);
    } finally {
        fs.writeFileSync(folder+"/measurements.json",JSON.stringify(results,null,2));
        await browser?.close();
        await server.close();
    }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
