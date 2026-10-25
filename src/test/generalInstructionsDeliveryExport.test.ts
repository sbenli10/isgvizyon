import { readFile } from "node:fs/promises";
import PizZip from "pizzip";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("file-saver", () => ({ saveAs: vi.fn() }));

import { generateGeneralInstructionsDeliveryDocx } from "@/lib/generalInstructionsDeliveryExport";

describe("general instructions delivery export", () => {
  beforeEach(async () => {
    const template = await readFile("public/templates/GENEL_TALIMATLAR_TESLIM_TUTANAGI.docx");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => template.buffer.slice(template.byteOffset, template.byteOffset + template.byteLength),
    }));
  });

  it("fills company, specialist, certificate and signature fields in the supplied template", async () => {
    const result = await generateGeneralInstructionsDeliveryDocx({
      companyName: "Örnek Sanayi A.Ş.",
      safetySpecialistName: "Ayşe Uzman",
      safetySpecialistCertificateNo: "C-12345",
      deliveredBy: "Ayşe Uzman",
      receivedBy: "Mehmet İşveren",
      deliveryDate: "2026-10-25",
    });

    const output = new PizZip(await result.blob.arrayBuffer());
    const documentXml = output.file("word/document.xml")?.asText() || "";

    expect(documentXml).toContain("Örnek Sanayi A.Ş.");
    expect(documentXml).toContain("Ayşe Uzman (Belge No: C-12345)");
    expect(documentXml).toContain("Mehmet İşveren");
    expect(documentXml).toContain("25.10.2026");
    expect(documentXml).not.toContain("______________________________");
    expect(result.fileName).toMatch(/^talimatlar-teslim-tutanagi-/);
  });
});
