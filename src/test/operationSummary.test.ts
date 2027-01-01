import { describe, expect, it } from "vitest";
import { complianceScore, documentDates } from "@/lib/operationSummary";

describe("Operasyon özeti", () => {
  const stats = { companies: 1, employees: 1248, documents: 4, trainings: 2, risks: 3 };
  it("korunan ağırlıkları ve üst sınırları uygular", () => {
    expect(complianceScore(stats)).toBe(56);
    expect(complianceScore({ ...stats, documents: 100, risks: 100, trainings: 100 })).toBe(100);
    expect(complianceScore({ ...stats, companies: 0 })).toBe(0);
  });
  it("eksik kaynakla yanıltıcı skor üretmez", () => {
    expect(complianceScore({ ...stats, documents: null })).toBeNull();
    expect(complianceScore({ ...stats, companies: null })).toBeNull();
  });
  it("süresi dolan evrakı bugün ve sonraki 30 günden ayırır", () => {
    const result = documentDates(["2026-12-31", "2027-01-01", "2027-01-31", "2027-02-01", null].map(valid_until => ({ valid_until })), "2027-01-01");
    expect(result.expired).toBe(1);
    expect(result.upcoming).toBe(2);
  });
});
