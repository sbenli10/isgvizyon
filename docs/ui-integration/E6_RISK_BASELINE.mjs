// Historical evidence only: reproduces pre-E6.1 behavior on the original E6 revision.
import { chromium } from "playwright";
import PizZip from "pizzip";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
// Run from the repository root. No real credentials or remote requests.
process.env.VITE_SUPABASE_URL = "http://127.0.0.1:59991";
process.env.VITE_SUPABASE_ANON_KEY = "audit-only";
process.env.VITE_SENTRY_DSN = "";
const port = Number(process.env.E6_PORT || 5251);
const base = "http://127.0.0.1:"+port;
const folder = process.argv[2] ?? "node_modules/.risk-" + Date.now();
assert.ok(!fs.existsSync(folder), "Use a clean audit output directory");
fs.mkdirSync(folder, { recursive: true });
const user = { id: "00000000-0000-4000-8000-000000000001", email: "uzman@example.test", role: "authenticated", aud: "authenticated", app_metadata: {}, user_metadata: { full_name: "Örnek Çağrı İpek Yıldırım" } };
const profile = { ...user, role: "inspector", name: "Örnek Çağrı İpek Yıldırım", full_name: "Örnek Çağrı İpek Yıldırım", is_active: true, organization_id: "00000000-0000-4000-8000-000000000002" };
const company = { name: "Örnek Çelik Üretim ve Endüstriyel Güvenlik Hizmetleri", id: "00000000-0000-4000-8000-000000000003", is_active: true, employee_count: 1248, hazard_class: "Çok Tehlikeli", created_at: "2025-01-01", user_id: user.id, organization_id: profile.organization_id };
const errors = [];
const assessment={id:user.id,user_id:user.id,company_id:company.id,organization_id:profile.organization_id,assessment_date:"2026-01-01",sector:"Test",status:"draft"};
const fixtures = {
    companies:[company], profiles:[profile], risk_assessments:[assessment],
    risk_items:[{id:company.id,assessment_id:assessment.id,department:"Test",hazard:"Test",risk:"Test",probability_1:10,frequency_1:1,severity_1:7,score_1:70,risk_class_1:"Önemli",probability_2:1,frequency_2:1,severity_2:1,score_2:1,risk_class_2:"Kabul Edilebilir"}]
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
    const overview={planCode:"osgb",status:"active",entitlements:[{featureKey:"form_builder.access",allowed:true,isEnabled:true}],plans:[]};

    await ctx.route("**/*",route=>{
        const request=route.request(),url=new URL(request.url());
        if(url.origin===base) return route.continue();
        if(url.origin!=="http://127.0.0.1:59991") return route.abort();
        const table=url.pathname.split("/").pop();
        const params=url.searchParams;

        let list=fixtures[table]??[];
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
        return route.fulfill({status:request.method()==="OPTIONS"?204:200,headers,json:table==="user"?user:table==="get_my_billing_overview"?overview:data});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(6500);
    page.setDefaultNavigationTimeout(30000);
    page.on("pageerror",e=>errors.push(e.message));
    const root=page.locator(".app-page-surface");


    try {
        await page.goto(base+"/inspections");
        await root.getByRole("combobox",{name:"Olasılık",exact:true}).waitFor({timeout:30000});
        for(const [o,s,f,score,label] of [
            [10,1,2,20,"Kabul Edilebilir"],[10,7,1,70,"Olası"],[1,100,2,200,"Önemli"],[10,40,1,400,"Yüksek"]
        ]){
            for(const [name,value] of [["Olasılık",o],["Şiddet",s],["Frekans",f]]){
                await root.getByRole("combobox",{name,exact:true}).click();
                await page.getByRole("option",{name:new RegExp("^"+value+" —")}).click();
            }
            await root.getByText(score.toFixed(1),{exact:true}).waitFor();
            await root.getByText(new RegExp(label+"$")).first().waitFor();
            await root.getByRole("button",{name:"Sıfırla"}).click();
        }
        console.log("Calculator boundaries OK");
        for(const matrix of [true,false]){
            await page.goto(base+"/risk-wizard");
            await root.locator("#risk-method").waitFor({timeout:30000});
            await root.locator("#risk-method").click();
            await page.getByRole("option",{name:matrix?"5x5 Matris":"Fine-Kinney",exact:true}).click();
            await root.getByRole("button",{name:/Risk Tablosu/}).first().click();
            await root.getByRole("button",{name:"Manuel Risk Maddesi Ekle"}).click();
            const field=(name,index=0)=>root.locator("label").filter({hasText:name}).nth(index).locator("..").locator("input,textarea");
            for(const [label,value] of [["Bölüm / Faaliyet","Test Atölyesi"],["Tehlike Kaynağı","Test Kaynagi"],["Olasılık (O)",matrix?"5":"10"],["Frekans (F)","1"],["Şiddet (S)",matrix?"5":"7"]]) await field(label).fill(value);
            for(const label of ["Olasılık (O)","Şiddet (S)"]) await field(label,1).fill("2");
            await field("Frekans (F)",1).fill("1");
            if(!matrix){
                for(const [score,label] of [[19,"Kabul Edilebilir"],[20,"Olasi"],[21,"Olasi"],[69,"Olasi"],[70,"Önemli"],[71,"Önemli"],[199,"Önemli"],[200,"Yüksek"],[201,"Yüksek"],[399,"Yüksek"],[400,"Yüksek"],[401,"Çok Yüksek"],[70,"Önemli"]]){
                    await field("Risk Puani (R)").fill(String(score));
                    assert.equal(await field("Risk Düzeyi").inputValue(),label);
                }
            }
            if(matrix){
                await field("Frekans (F)").fill("2");
                assert.equal(await field("Risk Puani (R)").inputValue(),"50");
                await field("Frekans (F)").fill("1");
            }
            assert.equal(await field("Risk Puani (R)").inputValue(),matrix?"25":"70");
            assert.equal(await field("Risk Düzeyi").inputValue(),matrix?"Olasi":"Önemli");
            assert.equal(await field("Risk Puani (R)",1).inputValue(),"4");
            await root.getByRole("button",{name:/Rapor/}).first().click();
            const file=folder+(matrix?"/matrix":"/kinney");
            for(const [name,ext] of [["PDF Indir","pdf"],["Word Dosyasi Indir","docx"]]){
                const download=page.waitForEvent("download",{timeout:25000});
                await root.getByRole("button",{name,exact:true}).click();
                await (await download).saveAs(file+"."+ext);
            }
            const xml=new PizZip(fs.readFileSync(file+".docx")).file("word/document.xml").asText();
            const docx=xml.replace(/<[^>]+>/g," ");
            const pdf=await getDocument({data:new Uint8Array(fs.readFileSync(file+".pdf")),useSystemFonts:true}).promise;
            let content="";
            for(let i=1;i<=pdf.numPages;i++) content+=(await (await pdf.getPage(i)).getTextContent()).items.map(x=>x.str).join(" ");
            await pdf.destroy();
            for(const output of [docx,content]){
                const row=output.replace(/\s+/g," ").split("Test Kaynagi").pop();
                assert.ok(row.includes(matrix?"5 1 5 25 Olası Risk":"10 1 7 70 Önemli Risk"),row.slice(0,200));
                assert.ok(row.includes("2 1 2 4 Kabul Edilebilir Risk"));
                console.log(row.slice(0,160));
            }
        }
        await page.evaluate(id=>sessionStorage.setItem("risk-editor-bridge",JSON.stringify({assessmentId:id})),assessment.id);
        await page.goto(base+"/risk-editor");
        const excel=root.getByRole("button",{name:"Excel",exact:true});
        await excel.waitFor({timeout:30000});
        const download=page.waitForEvent("download",{timeout:25000});
        await excel.click();
        await (await download).saveAs(folder+"/editor.xlsx");
        const zip=new PizZip(fs.readFileSync(folder+"/editor.xlsx"));
        const sheets=zip.file(/xl\/worksheets\/sheet\d+\.xml/).map(file=>file.asText());
        const sheet=sheets.find(xml=>xml.includes('r="J10"') && xml.includes('r="K10"'));
        assert.ok(sheet);
        for(const [cell,value] of [["J10","70"],["K10","Önemli"],["Q10","1"],["R10","Kabul Edilebilir"]]){
            const entry=sheet.match(new RegExp('<c r="'+cell+'"[^>]*>.*?</c>'))?.[0];
            assert.equal(entry?.replace(/<[^>]+>/g,""),value,cell);
        }
        assert.ok(sheets.some(xml=>xml.includes("70 ≤ R &lt; 200")));
        console.log("Excel cells and scale OK");
        // Exercise the editor's PDF builder locally without the share action.
        const bytes=await page.evaluate(async ({assessment,company,riskItems})=>{
            const {buildRiskAssessmentPdf}=await import("/src/lib/riskAssessmentPdfExport.ts");
            const doc=await buildRiskAssessmentPdf({assessment,company,riskItems,loadImageAsDataUrl:async()=>null});
            return Array.from(new Uint8Array(doc.output("arraybuffer")));
        },{assessment,company,riskItems:fixtures.risk_items});
        fs.writeFileSync(folder+"/editor.pdf",Buffer.from(bytes));
        const doc=await getDocument({data:new Uint8Array(bytes),useSystemFonts:true}).promise;
        const last=await (await doc.getPage(doc.numPages)).getTextContent();
        await doc.destroy();
        const row=last.items.map(item=>item.str).join(" ").replace(/\s+/g," ");
        console.log(row.slice(-400));
        assert.match(row,/70\s+Olası/);
    } catch(err) {
        console.log((await page.locator("body").innerText()).slice(-1000),errors);
        throw err;
    } finally {
        await ctx.close();
    }
}
async function main(){
    const vite=await import("vite");
    const server=await vite.createServer({root:".",server:{host:"127.0.0.1",port,strictPort:true},logLevel:"error"});
    await server.listen();
    let browser;
    try{
        browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-background-networking"]});
        await run(browser,"light");
        assert.deepEqual(errors,[]);
    } finally {

        await browser?.close();
        await server.close();
    }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
