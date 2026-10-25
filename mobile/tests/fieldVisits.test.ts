import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe,expect,it } from "vitest";
const root=join(__dirname,"..",".."),sql=readFileSync(join(root,"supabase","migrations","20261006120000_mobile_field_visits.sql"),"utf8"),photo=readFileSync(join(__dirname,"..","services","fieldPhotoService.ts"),"utf8"),location=readFileSync(join(__dirname,"..","services","locationService.ts"),"utf8"),list=readFileSync(join(__dirname,"..","app","(app)","saha","ziyaretler","index.tsx"),"utf8");
describe("Faz 3A saha güvenlik sözleşmesi",()=>{
it("organizasyon ve atama scope uygular",()=>{expect(sql).toContain("get_active_workspace_id");expect(sql).toContain("mobile_visit_assigned");expect(sql).toContain("assigned_profile_id=auth.uid()");});
it("ziyaret başlatmayı sorumlu veya yöneticiyle sınırlar",()=>{expect(sql).toContain("Visit assignment required");expect(sql).toContain("mobile_osgb_manager");});
it("aynı kullanıcı için ikinci aktif ziyareti engeller",()=>expect(sql).toContain("Another active visit exists"));
it("resmi zaman için sunucu now kullanır",()=>{expect(sql).toContain("actual_start_at=now()");expect(sql).toContain("actual_end_at=now()");});
it("tamamlamayı satır kilidi ve version ile tekilleştirir",()=>{expect(sql).toContain("for update");expect(sql).toContain("version conflict");expect(sql).toContain("osgb_mobile_visit_events");});
it("taslak ve query scope kullanıcı/organizasyon içerir",()=>{const draft=readFileSync(join(__dirname,"..","services","fieldDraftService.ts"),"utf8");expect(draft).toContain("user_id=? AND workspace_id=?");});
it("konumu yalnız foreground ve tek sefer alır",()=>{expect(location).toContain("requestForegroundPermissionsAsync");expect(location).toContain("getCurrentPositionAsync");expect(location).not.toContain("watchPosition");});
it("fotoğrafı JPEG yeniden kodlar ve EXIF istemez",()=>{expect(photo).toContain("SaveFormat.JPEG");expect(photo).toContain("exif:false");});
it("tamamlanan ziyareti doğrudan güncellemez",()=>expect(sql).toContain("visit_status<>'in_progress'"));
it("yanlış feature kullanım sayacı artırmaz",()=>{expect(sql).not.toContain("increment_feature_usage");expect(sql).toContain("osgb.access");});
it("320 px görünümde sabit genişlik kullanmaz",()=>{expect(list).not.toMatch(/width:\s*[3-9][0-9]{2,}/u);expect(list).toContain('width:"100%"');});
});
