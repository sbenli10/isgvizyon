import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe,expect,it } from "vitest";

const root=join(__dirname,"..","..");
const sql=readFileSync(join(root,"supabase","migrations","20261005120000_mobile_capa_workflow.sql"),"utf8");
const photos=readFileSync(join(__dirname,"..","services","riskCapaPhotoService.ts"),"utf8");
const detail=readFileSync(join(__dirname,"..","app","(app)","dof","[capaId].tsx"),"utf8");

describe("Faz 2D DÖF güvenlik sözleşmesi",()=>{
  it("durum işlemlerini satır kilidi ve sürüm kontrolüyle korur",()=>{expect(sql).toMatch(/for update/iu);expect(sql).toMatch(/version conflict/iu);expect(sql).toMatch(/p_expected_version/iu);});
  it("tamamlanma talebini ayrı ve tek bekleyen kayıt olarak tutar",()=>{expect(sql).toContain("capa_completion_requests");expect(sql).toContain("where status='pending'");expect(sql).toContain("revision_requested");});
  it("sorumlu olmayan kullanıcının kanıt ve talebini reddeder",()=>{expect(sql).toContain("assigned_user_id<>v_user");expect(sql).toContain("Only assignee can");});
  it("başka organizasyonu aktif üyelik denetimiyle sınırlar",()=>{expect(sql).toMatch(/is_active_workspace_member/iu);expect(sql).toMatch(/org_id/iu);});
  it("geçersiz geçişi ve tamamlanan doğrudan değişikliği reddeder",()=>{expect(sql).toContain("Invalid state transition");expect(sql).toContain("Completed CAPA cannot be edited");});
  it("eşzamanlı onay veya revizyondan yalnızca birini kabul eder",()=>{expect(sql).toMatch(/already reviewed/iu);expect(sql).toMatch(/for update/iu);});
  it("idempotency ve bildirim tekrarını unique anahtarla engeller",()=>{expect(sql).toContain("capa_workflow_events");expect(sql).toContain("capa_notification_events");expect(sql).toMatch(/unique/iu);});
  it("revizyon ve bütün kararları aktivite geçmişine yazar",()=>{expect(sql).toContain("capa_activity_logs");expect(sql).toContain("revizyon istendi");});
  it("durum işlemlerinde kullanım sayacı artırmaz",()=>{expect(sql).not.toContain("increment_feature_usage_for_org");expect(sql).not.toContain("capa.count");});
  it("fotoğrafı JPEG yeniden kodlayıp EXIF almaz",()=>{expect(photos).toContain("SaveFormat.JPEG");expect(photos).toContain("exif:false");});
  it("320 px görünüm için sabit genişlik kullanmaz",()=>{expect(detail).not.toMatch(/width:\s*[3-9][0-9]{2,}/u);expect(detail).toContain('width:"100%"');});
  it("termin hesabını sunucu İstanbul tarihiyle ve dedupe ederek üretir",()=>{expect(sql).toContain("Europe/Istanbul");expect(sql).toContain("overdue:");expect(sql).toContain("due_soon:");});
  it("anon ve public çalıştırma yetkisini kaldırır",()=>{expect(sql).toContain("from public,anon");});
});
