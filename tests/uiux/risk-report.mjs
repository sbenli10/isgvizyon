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
const assessment={id:user.id,user_id:user.id,company_id:company.id,organization_id:profile.organization_id,method:"fine_kinney",assessment_date:"2026-01-01",sector:"Test",status:"draft"};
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
        if(table==="risk_items" && request.method()==="POST"){
            const added={...request.postDataJSON(),id:"00000000-0000-4000-8000-000000000011"};
            fixtures.risk_items.push(added);
            list=[added];
        }
        if(table==="risk_items" && request.method()==="PATCH"){
            for(const item of list) Object.assign(item,request.postDataJSON());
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
    page.on("dialog",dialog=>dialog.accept());


    try {
        await page.goto(base+"/inspections");
        await root.getByRole("combobox",{name:"Olasılık",exact:true}).waitFor({timeout:30000});
        for(const [o,s,f,score,label] of [
            [10,1,2,20,"Olası"],[10,7,1,70,"Önemli"],[1,100,2,200,"Yüksek"],[10,40,1,400,"Çok Yüksek"]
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
        await root.getByRole("combobox",{name:"Risk yöntemi"}).click();
        await page.getByRole("option",{name:"5x5 Matris"}).click();
        for(const name of ["Olasılık","Şiddet"]){
            await root.getByRole("combobox",{name,exact:true}).click();
            await page.getByRole("option",{name:"5",exact:true}).click();
        }
        await root.getByText("25.0",{exact:true}).waitFor();
        await root.getByText("Çok Yüksek",{exact:true}).first().waitFor();
        for(const matrix of [true,false]){
            await page.goto(base+"/risk-wizard");
            await root.locator("#risk-method").waitFor({timeout:30000});
            await root.locator("#risk-method").click();
            await page.getByRole("option",{name:matrix?"5x5 Matris":"Fine-Kinney",exact:true}).click();
            await root.getByRole("button",{name:/Risk Tablosu/}).first().click();
            await root.getByRole("button",{name:"Manuel Risk Maddesi Ekle"}).click();
            const field=(name,index=0)=>root.locator("label").filter({hasText:name}).nth(index).locator("..").locator("input,textarea");
            for(const [label,value] of [["Bölüm / Faaliyet","Test Atölyesi"],["Tehlike Kaynağı","Test Kaynagi"],["Olasılık (O)",matrix?"5":"10"],["Şiddet (S)",matrix?"5":"40"]]) await field(label).fill(value);
            for(const label of ["Olasılık (O)","Şiddet (S)"]) await field(label,1).fill("2");
            if(matrix){
                assert.equal(await field("Frekans (F)").count(),0);
                await field("Olasılık (O)").fill("6");
                assert.equal(await field("Risk Puani (R)").inputValue(),"");
                await field("Olasılık (O)").fill("5");
                await root.getByRole("button",{name:/Firma/}).first().click();
                await root.locator("#risk-method").click();
                await page.getByRole("option",{name:"Fine-Kinney",exact:true}).click();
                await root.getByRole("button",{name:/Risk Tablosu/}).first().click();
                await field("Frekans (F)").fill("2");
                assert.equal(await field("Risk Puani (R)").inputValue(),"50");
                await root.getByRole("button",{name:/Firma/}).first().click();
                await root.locator("#risk-method").click();
                await page.getByRole("option",{name:"5x5 Matris",exact:true}).click();
                await root.getByRole("button",{name:/Risk Tablosu/}).first().click();
            } else {
                await field("Frekans (F)").fill("1");
                await field("Frekans (F)",1).fill("1");
            }
            assert.equal(await field("Risk Puani (R)").inputValue(),matrix?"25":"400");
            assert.equal(await field("Risk Düzeyi").inputValue(),"Çok Yüksek");
            assert.equal(await field("Risk Puani (R)",1).inputValue(),"4");
            await root.getByRole("button",{name:/Rapor/}).first().click();
            const file=folder+(matrix?"/matrix":"/kinney");
            for(const [name,ext] of [["PDF Indir","pdf"],["Word Dosyasi Indir","docx"]]){
                const download=page.waitForEvent("download",{timeout:25000});
                await root.getByRole("button",{name,exact:true}).click();
                await (await download).saveAs(file+"."+ext);
            }
            const xml=new PizZip(fs.readFileSync(file+".docx")).file("word/document.xml").asText();
            if(!matrix) assert.ok(xml.includes("R ≥ 400") && !xml.includes("≤ 400"));
            const docx=xml.replace(/<[^>]+>/g," ");
            const pdf=await getDocument({data:new Uint8Array(fs.readFileSync(file+".pdf")),useSystemFonts:true}).promise;
            let content="";
            for(let i=1;i<=pdf.numPages;i++) content+=(await (await pdf.getPage(i)).getTextContent()).items.map(x=>x.str).join(" ");
            await pdf.destroy();
            for(const output of [docx,content]){
                const row=output.replace(/\s+/g," ").split("Test Kaynagi").pop();
                assert.ok(row.includes(matrix?"5 5 25 Çok Yüksek Risk":"10 1 40 400 Çok Yüksek Risk"),row.slice(0,200));
                assert.ok(row.includes(matrix?"2 2 4 Düşük Risk":"2 1 2 4 Kabul Edilebilir Risk"));
                assert.ok(output.includes(matrix?"5x5 Matris":"Fine-Kinney"));
                if(matrix) assert.ok(!output.includes("400"));
                console.log(row.slice(0,160));
            }
        }
        for(const [ext,lib,fn] of [["pdf","reportsPdfExport","generateHazardAnalysisPdf"],["docx","reportsWordExport","generateHazardAnalysisWord"]]){
            const download=page.waitForEvent("download",{timeout:30000});
            await page.evaluate(async ({lib,fn,ext})=>{
                const {normalizePhotoRisk}=await import("/src/lib/riskEngine.ts");
                const exporter=await import("/src/lib/"+lib+".ts");
                await exporter[fn]({fileName:"photo."+ext,analyses:[normalizePhotoRisk({
                    probability:10,frequency:1,severity:40,riskLevel:"Kritik",hazardDescription:"Test"
                })]});
            },{lib,fn,ext});
            const file=folder+"/photo."+ext;
            await (await download).saveAs(file);
            let content;
            if(ext==="docx") content=new PizZip(fs.readFileSync(file)).file("word/document.xml").asText().replace(/<[^>]+>/g," ");
            else {
                const pdf=await getDocument({data:new Uint8Array(fs.readFileSync(file)),useSystemFonts:true}).promise;
                content="";
                for(let i=1;i<=pdf.numPages;i++) content+=(await (await pdf.getPage(i)).getTextContent()).items.map(x=>x.str).join(" ");
                await pdf.destroy();
            }
            assert.match(content,/Çok Yüksek/);
            assert.match(content,/400/);
            assert.doesNotMatch(content,/Kritik/);
        }
        fixtures.risk_items.push({...fixtures.risk_items[0],id:user.id,severity_1:40,score_1:400,risk_class_1:"Çok Yüksek",sort_order:1});
        for(const matrix of [false,true]){
            if(matrix){
                assert.equal(fixtures.risk_items[0].risk_class_1,"Önemli");
                assert.equal(fixtures.risk_items[0].score_1,70);
                assessment.method="l_matrix";
                fixtures.risk_items=[];
            }
            await page.evaluate(id=>sessionStorage.setItem("risk-editor-bridge",JSON.stringify({assessmentId:id})),assessment.id);
            await page.goto(base+"/risk-editor");
            const excel=root.getByRole("button",{name:"Excel",exact:true});
            await excel.waitFor({timeout:30000});
            await root.getByRole("button",{name:"Editöre Geç"}).click();
            if(matrix){
                const created=page.waitForResponse(r=>r.url().includes("/risk_items") && r.request().method()==="POST");
                await root.getByRole("button",{name:"Manuel Risk Ekle"}).first().click();
                await created;
                const row=fixtures.risk_items[0];
                assert.equal(row.score_1,9);
                assert.equal(row.risk_class_1,"Orta");
                const controls=root.locator("tr").filter({hasText:"Yeni tehlike"}).getByRole("combobox");
                for(const index of [0,1]){
                    await controls.nth(index).click();
                    const changed=page.waitForResponse(r=>r.url().includes("/risk_items") && r.request().method()==="PATCH");
                    await page.getByRole("option",{name:"5",exact:true}).click();
                    await changed;
                }
                assert.equal(row.score_1,25);
                assert.equal(row.risk_class_1,"Çok Yüksek");
            }
            assert.ok(await root.getByRole("combobox",{name:"Risk yöntemi"}).isDisabled());
            const download=page.waitForEvent("download",{timeout:25000});
            await excel.click();
            await (await download).saveAs(folder+(matrix?"/matrix-editor.xlsx":"/editor.xlsx"));
            const zip=new PizZip(fs.readFileSync(folder+(matrix?"/matrix-editor.xlsx":"/editor.xlsx")));
            const sheets=zip.file(/xl\/worksheets\/sheet\d+\.xml/).map(file=>file.asText());
            const sheet=sheets.find(xml=>xml.includes('r="J10"') && xml.includes('r="K10"'));
            assert.ok(sheet);
            for(const [cell,value] of [["J10",matrix?"25":"70"],["K10",matrix?"Çok Yüksek":"Önemli"],["Q10","1"],["R10",matrix?"Düşük":"Kabul Edilebilir"]]){
                const entry=sheet.match(new RegExp('<c r="'+cell+'"[^>]*>.*?</c>'))?.[0];
                assert.equal(entry?.replace(/<[^>]+>/g,""),value,cell);
            }
            assert.ok(sheets.some(xml=>xml.includes(matrix?"16–25":"70 ≤ R &lt; 200")));
            assert.ok(sheet.includes(matrix?"5x5 Matris":"Fine-Kinney"));
            assert.ok(!sheets.some(xml=>xml.includes("KESİN RİSK")));
            if(!matrix){
                assert.ok(sheet.includes('r="J11"><v>400</v>') && sheet.includes("Çok Yüksek"));
                assert.ok(sheets.some(xml=>xml.includes("R ≥ 400")));
                assert.ok(!sheets.some(xml=>xml.includes("≤ 400")));
            }
            if(matrix) {
                assert.ok(!sheets.some(xml=>xml.includes("400") || xml.includes("Frekans(F)")));
                for(const address of ["H10","O10"]){
                    const cell=sheet.match(new RegExp('<c r="'+address+'"[^>]*>.*?</c>'))?.[0];
                    assert.equal(cell?.replace(/<[^>]+>/g,"") ?? "","");
                }
            }
            console.log("Excel cells and scale OK");
            // Exercise the editor's PDF builder locally without the share action.
            const bytes=await page.evaluate(async ({assessment,company,riskItems})=>{
                const {buildRiskAssessmentPdf}=await import("/src/lib/riskAssessmentPdfExport.ts");
                const doc=await buildRiskAssessmentPdf({assessment,company,riskItems,loadImageAsDataUrl:async()=>null});
                return Array.from(new Uint8Array(doc.output("arraybuffer")));
            },{assessment,company,riskItems:fixtures.risk_items});
            fs.writeFileSync(folder+(matrix?"/matrix-editor.pdf":"/editor.pdf"),Buffer.from(bytes));
            const doc=await getDocument({data:new Uint8Array(bytes),useSystemFonts:true}).promise;
            const last=await (await doc.getPage(doc.numPages)).getTextContent();
            if(!matrix){
                let reference="";
                for(let i=1;i<=doc.numPages;i++){
                    const content=await (await doc.getPage(i)).getTextContent();
                    reference+=content.items.map(item=>item.str).join(" ");
                }
                assert.match(reference,/R\s*≥\s*400\s+Çok Yüksek/);
                assert.doesNotMatch(reference,/≤\s*400/);
            }
            if(matrix) {
                for(let i=1;i<=doc.numPages;i++){
                    const content=await (await doc.getPage(i)).getTextContent();
                    assert.doesNotMatch(content.items.map(item=>item.str).join(" "),/kinney|frekans/i);
                }
            }
            await doc.destroy();
            const row=last.items.map(item=>item.str).join(" ").replace(/\s+/g," ");
            console.log(row.slice(-400));
            assert.match(row,matrix?/25\s+Çok Yüksek/:/70\s+Önemli/);
            assert.ok(row.includes(matrix?"5x5 Matris":"Fine-Kinney"));
            if(!matrix) assert.match(row,/400\s+Çok Yüksek/);
        }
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
