import{readFileSync}from"node:fs";
import{join}from"node:path";
import{describe,expect,it}from"vitest";
const root=join(__dirname,"..",".."),sql=readFileSync(join(root,"supabase","migrations","20261009120000_mobile_specialist_work_desk.sql"),"utf8"),screen=readFileSync(join(__dirname,"..","app","(app)","(tabs)","index.tsx"),"utf8"),service=readFileSync(join(__dirname,"..","services","workDeskService.ts"),"utf8");
describe("İSG uzmanı çalışma masası güvenlik sözleşmesi",()=>{
 it("aktif IGU atamasını ve aktif organizasyonu zorunlu tutar",()=>{expect(sql).toContain("p.role='igu'");expect(sql).toContain("a.assigned_role='igu'");expect(sql).toContain("is_active_workspace_member");});
 it("istemciden kullanıcı veya organizasyon kimliği almaz",()=>{expect(sql).toContain("auth.uid()");expect(sql).toContain("get_active_workspace_id()");expect(sql).not.toMatch(/p_(user|organization)_id/);});
 it("Europe/Istanbul sunucu tarihini kullanır",()=>expect(sql).toContain("timezone('Europe/Istanbul',now())::date"));
 it("özetleri dar ve sayfalı döndürür",()=>{expect(sql).toContain("p_company_offset");expect(sql).toContain("p_company_limit");expect(sql).toContain("limit least");});
 it("hassas olay ve sağlık alanlarını döndürmez",()=>expect(sql).not.toMatch(/tc_number|diagnosis|treatment|witness|health_detail/i));
 it("taslakları kullanıcı ve organizasyon kapsamında okur",()=>expect(service).toContain("WHERE user_id=? AND workspace_id=?"));
 it("query key kullanıcı ve organizasyonu içerir",()=>{const query=readFileSync(join(__dirname,"..","lib","query.ts"),"utf8");expect(query).toContain('["mobile","work-desk",u,o]');});
 it("320 px görünümde yatay sabit genişlik kullanmaz",()=>{expect(screen).not.toMatch(/width:\s*[3-9][0-9]{2,}/u);expect(screen).toContain('width:"100%"');});
 it("ana ekran yönetici dili kullanmaz",()=>expect(screen).not.toMatch(/Yönetici Paneli|Operasyon Yöneticisi|Yönetim/));
});
