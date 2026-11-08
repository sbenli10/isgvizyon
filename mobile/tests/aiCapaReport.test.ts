import { describe, expect, it } from "vitest";
import { buildAiCapaReportHtml, getVerifiedLegalBasis } from "@/lib/aiCapaReport";

describe("AI DÖF raporu", () => {
  it("A4 rapor başlıklarını ve dört sütunlu bulguyu üretir", () => {
    const html = buildAiCapaReportHtml({
      reportDate: "12.10.2026",
      preparerName: "Uzman Kullanıcı",
      companyName: "Örnek Firma",
      location: "İmalat hattı",
      items: [{ findingDescription: "Elektrik panosu açık", riskDescription: "Elektrik çarpması", correctiveAction: "Pano kilitlenmeli", priority: "Yüksek", assigneeName: "Sorumlu", deadline: "19.10.2026" }],
    });
    expect(html).toContain("TESPİT EDİLEN UYGUNSUZLUK");
    expect(html).toContain("RİSK ANALİZİ");
    expect(html).toContain("MEVZUAT DAYANAĞI");
    expect(html).toContain("ÖNERİLEN DÖF (AKSİYON)");
    expect(html).toContain("Elektrik Tesislerinde Topraklamalar Yönetmeliği");
  });

  it("AI metnini çalıştırılabilir HTML olarak rapora taşımaz", () => {
    const html = buildAiCapaReportHtml({ reportDate: "12.10.2026", preparerName: "A", companyName: "B", items: [{ findingDescription: "<script>alert(1)</script>", riskDescription: "risk", correctiveAction: "önlem", priority: "Orta", assigneeName: "S", deadline: "20.10.2026" }] });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("mevzuat dayanağını AI cevabından değil doğrulanmış eşleştirmeden alır", () => {
    expect(getVerifiedLegalBasis("Yangın tüpü eksik", "Yangın riski", "depo")).toContain("Binaların Yangından Korunması");
  });

  it("her bulgunun birden fazla fotoğraf kanıtını rapora ekler", () => {
    const html = buildAiCapaReportHtml({ reportDate: "08.11.2026", preparerName: "A", companyName: "B", items: [{ findingDescription: "Bulgu", riskDescription: "Risk", correctiveAction: "Önlem", priority: "Orta", assigneeName: "S", deadline: "15.11.2026", photoDataUris: ["data:image/jpeg;base64,abc", "data:image/jpeg;base64,def"] }] });
    expect(html).toContain("1. bulgu — fotoğraf 1");
    expect(html).toContain("1. bulgu — fotoğraf 2");
    expect(html).toContain("data:image/jpeg;base64,abc");
    expect(html).toContain("data:image/jpeg;base64,def");
  });
});
