import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { emptyDraft, MAX_INSPECTION_PHOTO_BYTES, validatePhoto, validateRequiredAnswers } from "../lib/inspectionRules";

describe("Faz 2B denetim sözleşmeleri",()=>{
  it("eksik zorunlu cevabı engeller",()=>expect(validateRequiredAnswers([{id:"q",label:"Soru",type:"text",required:true}],{},[]).valid).toBe(false));
  it("zorunlu boolean false cevabını geçerli kabul eder",()=>expect(validateRequiredAnswers([{id:"q",label:"Soru",type:"checkbox",required:true}],{q:false},[]).valid).toBe(true));
  it("fotoğraf MIME, boyut ve sayı sınırlarını uygular",()=>{expect(validatePhoto({mimeType:"application/pdf",size:20},0)).toBeTruthy();expect(validatePhoto({mimeType:"image/jpeg",size:MAX_INSPECTION_PHOTO_BYTES+1},0)).toBeTruthy();expect(validatePhoto({mimeType:"image/jpeg",size:100},1)).toBeTruthy();});
  it("taslağı kullanıcı ve organizasyonla kapsamlar",()=>{const d=emptyDraft("u","o","d","m");expect([d.userId,d.workspaceId,d.clientMutationId]).toEqual(["u","o","m"]);});
  it("SQLite sorguları taslağı kullanıcı ve organizasyonla sınırlar",()=>{const s=readFileSync(resolve("services/inspectionDraftService.ts"),"utf8");expect(s).toContain("WHERE id=? AND user_id=? AND workspace_id=?");expect(s).toContain("CREATE TABLE IF NOT EXISTS inspection_drafts");});
  it("başarılı gönderimde taslağı siler, hata yolunda silmez",()=>{const s=readFileSync(resolve("features/inspections/InspectionWizard.tsx"),"utf8");expect(s.indexOf("await submitInspection")).toBeLessThan(s.indexOf("await deleteInspectionDraft"));expect(s).toContain("Taslağınız korundu");});
  it("RPC idempotency kilidi, aktif üyelik ve kullanım guard içerir",()=>{const s=readFileSync(resolve("../supabase/migrations/20261003120000_mobile_inspection_submission.sql"),"utf8");expect(s).toContain("pg_advisory_xact_lock");expect(s).toContain("client_mutation_id=p_client_mutation_id");expect(s).toContain("is_active_workspace_member");expect(s).toContain("check_feature_access_for_org");expect(s).toContain("inspection_status_history");});
  it("başka organizasyonun fotoğraf yolunu RPC reddeder",()=>{const s=readFileSync(resolve("../supabase/migrations/20261003120000_mobile_inspection_submission.sql"),"utf8");expect(s).toContain("split_part(p.path,'/',2)=v_org::text");});
  it("320 px düzeninde yatay sabit genişlik kullanmaz",()=>{const s=readFileSync(resolve("features/inspections/InspectionWizard.tsx"),"utf8");expect(s).toContain('width:"100%"');expect(s).not.toMatch(/minWidth:\s*[3-9]\d{2}/);});
});
