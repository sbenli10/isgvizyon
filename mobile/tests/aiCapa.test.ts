import { describe, expect, it } from "vitest";
import { aiCapaAnalysisSchema, emptyAiCapaDraft } from "@/types/aiCapa";
import { aiConfidenceLabel, applyCommonAssignment, chooseInitialCompany, dateAfterDays, hasValidSelectedSuggestions } from "@/lib/aiCapaUx";

const suggestion = {
  suggestionId: "11111111-1111-4111-8111-111111111111",
  findingDescription: "Koruyucu korkuluk eksik",
  riskDescription: "Yüksekten düşme riski",
  correctiveAction: "Uygun korkuluk monte edilmeli",
  suggestedPriority: "Yüksek" as const,
  confidence: 0.88,
  sourcePhotoPath: "org/user/ai-capa/analysis/photo.jpg",
  warnings: [],
};
const valid = {
  success: true as const,
  mode: "ai-capa-storage" as const,
  analysisId: "22222222-2222-4222-8222-222222222222",
  modelVersion: "gemini-test",
  analyzedAt: "2026-10-08T10:00:00.000Z",
  suggestions: [suggestion],
  warning: "AI önerisi",
};

describe("AI DÖF sözleşmesi", () => {
  it("ortak strict yanıtı kabul eder", () => expect(aiCapaAnalysisSchema.safeParse(valid).success).toBe(true));
  it("geçersiz JSON alanlarını ve önceliği reddeder", () => expect(aiCapaAnalysisSchema.safeParse({ ...valid, suggestions: [{ ...suggestion, suggestedPriority: "urgent", html: "<script>" }] }).success).toBe(false));
  it("taslakları kullanıcı ve organizasyona göre kapsamlar", () => {
    const draft = emptyAiCapaDraft("u", "o", "11111111-1111-4111-8111-111111111111");
    expect([draft.userId, draft.workspaceId, draft.analysisId]).toEqual(["u", "o", draft.id]);
    expect(draft.entryMode).toBe("ai");
  });
  it("HTML benzeri AI içeriğini düz metin olarak tutar", () => {
    const parsed = aiCapaAnalysisSchema.parse({ ...valid, suggestions: [{ ...suggestion, findingDescription: "<script>alert(1)</script> korkuluk" }] });
    expect(parsed.suggestions[0]!.findingDescription).toContain("<script>");
  });
  it("tek firmayı otomatik, son firmayı yalnız doğrulanmış listeden seçer", () => {
    const companies = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
    expect(chooseInitialCompany([companies[0]!], null)?.id).toBe("a");
    expect(chooseInitialCompany(companies, "b")?.id).toBe("b");
    expect(chooseInitialCompany(companies, "other")).toBeNull();
  });
  it("confidence değerini kesin yüzde yerine açıklayıcı seviyeye dönüştürür", () => {
    expect([aiConfidenceLabel(0.2), aiConfidenceLabel(0.6), aiConfidenceLabel(0.9)]).toEqual(["Düşük AI güveni", "Orta AI güveni", "Yüksek AI güveni"]);
  });
  it("ortak atamayı yalnız seçili bulgulara uygular", () => {
    const items = [
      { ...suggestion, selected: true, assignedUserId: "", deadline: "" },
      { ...suggestion, suggestionId: "33333333-3333-4333-8333-333333333333", selected: false, assignedUserId: "", deadline: "" },
    ];
    const result = applyCommonAssignment(items, "user-1", "2026-10-15", "Kritik");
    expect(result[0]).toMatchObject({ assignedUserId: "user-1", deadline: "2026-10-15", suggestedPriority: "Kritik" });
    expect(result[1]?.assignedUserId).toBe("");
  });
  it("en az bir geçerli seçili bulgu gerektirir", () => {
    expect(hasValidSelectedSuggestions([{ ...suggestion, selected: true, assignedUserId: "", deadline: "" }])).toBe(true);
    expect(hasValidSelectedSuggestions([{ ...suggestion, selected: false, assignedUserId: "", deadline: "" }])).toBe(false);
  });
  it("hızlı termin gün sayısını korur", () => expect(dateAfterDays(7, new Date("2026-10-08T09:00:00+03:00"))).toBe("2026-10-15"));
  it("servis organizasyon, oluşturucu, durum veya resmi zamanı göndermez", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../services/aiCapaService.ts", import.meta.url), "utf8"));
    const batchSource = source.slice(source.indexOf("export async function submitAiCapaBatch"));
    for (const forbidden of ["p_organization_id", "p_user_id", "p_status", "p_created_at"]) expect(batchSource).not.toContain(forbidden);
  });
  it("fotoğraf servisi JPEG üretip EXIF bilgisini kapatır", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../services/aiCapaPhotoService.ts", import.meta.url), "utf8"));
    expect(source).toContain("SaveFormat.JPEG");
    expect(source).toMatch(/exif:\s*false/);
    expect(source).toContain("manual-capa");
  });
  it("AI isteği taze oturum ve kontrollü zaman aşımı kullanır", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../services/aiCapaService.ts", import.meta.url), "utf8"));
    expect(source).toContain("refreshSession");
    expect(source).toContain("AI_ANALYSIS_TIMEOUT_MS");
    expect(source).toContain("timeout: AI_ANALYSIS_TIMEOUT_MS");
  });
  it("migration atomik ve idempotenttir, mevcut sayacı kullanır", async () => {
    const sql = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../../supabase/migrations/20261004000500_ai_capa_tracking.sql", import.meta.url), "utf8"));
    for (const phrase of ["pg_advisory_xact_lock", "batch_client_mutation_id", "suggestion_already_tracked", "check_feature_access_for_org(v_org,'capa.count')", "insert into public.capa_records", "insert into public.capa_activity_logs", "security definer", "revoke all"]) expect(sql.toLowerCase()).toContain(phrase.toLowerCase());
    expect(sql).not.toContain("increment_my_feature_usage");
  });
  it("manuel mobil bulguları aynı batch RPC içinde güvenli biçimde destekler", async () => {
    const sql = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../../supabase/migrations/20261008120000_extend_ai_capa_batch_manual.sql", import.meta.url), "utf8"));
    for (const phrase of ["create or replace function public.create_ai_capa_batch", "active_membership_required", "company_not_accessible", "assignee_not_active_member", "mobile_manual", "p_analysis_id is null", "pg_advisory_xact_lock", "check_feature_access_for_org(v_org,'capa.count')"]) expect(sql.toLowerCase()).toContain(phrase.toLowerCase());
    expect(sql).not.toContain("increment_my_feature_usage");
  });
  it("manuel DÖF fotoğrafını özel bucket yolu ve dar metadata kontrolüyle kabul eder", async () => {
    const sql = await import("node:fs/promises").then((fs) => fs.readFile(new URL("../../supabase/migrations/20261018123000_allow_manual_capa_evidence.sql", import.meta.url), "utf8"));
    for (const phrase of ["manual-capa", "p_batch_client_mutation_id::text", "capa-evidence", "image/jpeg", "5242880", "storage://capa-evidence/"]) expect(sql.toLowerCase()).toContain(phrase.toLowerCase());
    expect(sql).not.toContain("manual_photo_requires_analysis");
  });
  it("her bulgu için en fazla dört ayrı fotoğraf yolu gönderir ve backend kapsamını doğrular", async () => {
    const fs = await import("node:fs/promises");
    const service = await fs.readFile(new URL("../services/aiCapaService.ts", import.meta.url), "utf8");
    const photoService = await fs.readFile(new URL("../services/aiCapaPhotoService.ts", import.meta.url), "utf8");
    const screen = await fs.readFile(new URL("../app/(app)/dof/ai-olustur/onizleme.tsx", import.meta.url), "utf8");
    const sql = await fs.readFile(new URL("../../supabase/migrations/20261108183000_ai_capa_multiple_finding_evidence.sql", import.meta.url), "utf8");
    expect(service).toContain("evidencePhotoPaths");
    expect(photoService).toContain("uploadFindingCapaPhoto");
    expect(screen).toContain("MAX_FINDING_PHOTOS = 4");
    for (const phrase of ["evidencePhotoPaths", "jsonb_array_length(v_evidence_photos)>4", "v_evidence_photo", "manual-capa", "p_batch_client_mutation_id::text", "5242880", "storage://capa-evidence/"]) expect(sql).toContain(phrase);
  });
  it("web DÖF fotoğraf akışı expo-file-system yüklemeden çalışır", async () => {
    const fs = await import("node:fs/promises");
    const webAdapter = await fs.readFile(new URL("../lib/aiCapaFiles.web.ts", import.meta.url), "utf8");
    const photoService = await fs.readFile(new URL("../services/aiCapaPhotoService.ts", import.meta.url), "utf8");
    const draftService = await fs.readFile(new URL("../services/aiCapaDraftService.ts", import.meta.url), "utf8");
    expect(webAdapter).not.toContain("expo-file-system");
    expect(photoService).not.toContain("expo-file-system");
    expect(draftService).not.toContain("expo-file-system");
    expect(webAdapter).toContain("readAsDataURL");
  });
});
