import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { mergeDirectoryPages } from "../lib/directory";

const serviceSource = readFileSync(resolve("services/directoryService.ts"), "utf8");
const COMPANY_LIST_COLUMNS = serviceSource.match(/COMPANY_LIST_COLUMNS = "([^"]+)"/)?.[1] ?? "*";
const EMPLOYEE_LIST_COLUMNS = serviceSource.match(/EMPLOYEE_LIST_COLUMNS = "([^"]+)"/)?.[1] ?? "*";

describe("Faz 2A veri sözleşmeleri", () => {
  it("çalışan liste sorgusu hassas kolonları çekmez", () => {
    for (const forbidden of ["tc_number", "address", "allergies", "blood_type", "chronic_diseases", "certifications", "encrypted", "hash"]) expect(EMPLOYEE_LIST_COLUMNS).not.toContain(forbidden);
    expect(EMPLOYEE_LIST_COLUMNS).toContain("company_id");
  });
  it("firma listesi select yıldız kullanmaz", () => {
    expect(COMPANY_LIST_COLUMNS).not.toContain("*");
    expect(EMPLOYEE_LIST_COLUMNS).not.toContain("*");
  });
  it("sayfalar aynı kaydı iki kez birleştirmez", () => {
    const page = (items: Array<{ id: string }>, pageNumber: number) => ({ items, page: pageNumber, pageSize: 20, total: 3, hasMore: false });
    expect(mergeDirectoryPages([page([{ id: "a" }, { id: "b" }], 0), page([{ id: "b" }, { id: "c" }], 1)]).map((item) => item.id)).toEqual(["a", "b", "c"]);
  });
  it("arama debounce gecikmesi kontrollüdür", () => {
    const source = readFileSync(resolve("hooks/useDebouncedValue.ts"), "utf8");
    expect(source).toContain("SEARCH_DEBOUNCE_MS = 350");
  });
  it("çalışan sorgusunu firma kimliğiyle kapsamlar", () => {
    expect(serviceSource).toContain('.eq("company_id", companyId)');
    expect(serviceSource).toContain('await getCompany(workspaceId, companyId, signal)');
  });
  it("RLS migration aktif çalışma alanı üyeliğini zorunlu tutar", () => {
    const source = readFileSync(resolve("../supabase/migrations/20261002120000_secure_mobile_company_employee_reads.sql"), "utf8");
    expect(source).toContain("is_active_workspace_member");
    expect(source).toContain("as restrictive");
    expect(source).toContain('drop policy if exists "Users can view own employees"');
  });
});
