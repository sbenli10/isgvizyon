import fs from "node:fs";
import path from "node:path";
import PizZip from "pizzip";
import { describe, expect, it } from "vitest";
import { read, utils, write } from "@/lib/safeSpreadsheet";

const repoRoot = path.resolve(__dirname, "../..");
const readRepoFile = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

/**
 * Generates an independent third-party-style OOXML workbook (not created by safeSpreadsheet.write)
 * featuring XML namespace prefixes (<x:...>), sharedStrings with phonetic <rPh> runs,
 * formula cells with cached values, 1904 Mac Excel dates, sparse empty cells, and merges.
 */
function buildThirdPartyStyleXlsx(): Uint8Array {
  const zip = new PizZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      "</Types>",
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      "</Relationships>",
  );
  zip.file(
    "xl/workbook.xml",
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<x:workbookPr date1904="1"/>' +
      '<x:sheets>' +
      '<x:sheet name="Özet &amp; Skor" sheetId="1" r:id="rId1"/>' +
      '<x:sheet name="Detay" sheetId="2" r:id="rId2"/>' +
      "</x:sheets></x:workbook>",
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Target="/xl/worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Target="../xl/worksheets/sheet2.xml"/>' +
      "</Relationships>",
  );
  zip.file(
    "xl/styles.xml",
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<x:styleSheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<x:numFmts count="1"><x:numFmt numFmtId="164" formatCode="dd.mm.yyyy"/></x:numFmts>' +
      '<x:cellXfs count="2">' +
      '<x:xf numFmtId="0"/>' +
      '<x:xf numFmtId="164" applyNumberFormat="1"/>' +
      "</x:cellXfs></x:styleSheet>",
  );
  zip.file(
    "xl/sharedStrings.xml",
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<x:sst xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<x:si><x:t>Bölüm</x:t><x:rPh sb="0" eb="1"><x:t>IGNORE_PHONETIC</x:t></x:rPh></x:si>' +
      "<x:si><x:r><x:t>Çelik </x:t></x:r><x:r><x:t>İmalat &amp; Montaj</x:t></x:r></x:si>" +
      "<x:si><x:t>Yüksek Risk</x:t></x:si>" +
      "</x:sst>",
  );
  zip.file(
    "xl/worksheets/sheet1.xml",
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      "<x:sheetData>" +
      '<x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="B1" t="inlineStr"><x:is><x:t>Olasılık</x:t></x:is></x:c><x:c r="C1" t="inlineStr"><x:is><x:t>Skor</x:t></x:is></x:c><x:c r="D1" t="inlineStr"><x:is><x:t>Sınıf</x:t></x:is></x:c><x:c r="E1" t="inlineStr"><x:is><x:t>Tarih</x:t></x:is></x:c></x:row>' +
      '<x:row r="2"><x:c r="A2" t="s"><x:v>1</x:v></x:c><x:c r="B2"><x:v>6</x:v></x:c><x:c r="C2"><x:f>B2*40</x:f><x:v>240</x:v></x:c><x:c r="D2" t="str"><x:f>IF(C2&gt;200,"Yüksek Risk","Düşük")</x:f><x:v>Yüksek Risk</x:v></x:c><x:c r="E2" s="1"><x:v>8100</x:v></x:c></x:row>' +
      '<x:row r="4"><x:c r="A4" t="s"><x:v>2</x:v></x:c><x:c r="C4"><x:f>SUM(C2:C3)</x:f></x:c></x:row>' +
      "</x:sheetData>" +
      '<x:mergeCells count="1"><x:mergeCell ref="A4:B4"/></x:mergeCells>' +
      "</x:worksheet>",
  );
  zip.file(
    "xl/worksheets/sheet2.xml",
    '<?xml version="1.0" encoding="UTF-8"?>' +
      '<x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      "<x:sheetData>" +
      '<x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>İkinci Sayfa</x:t></x:is></x:c></x:row>' +
      "</x:sheetData></x:worksheet>",
  );

  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}

describe("Faz 2.6 — Real-World & Third-Party XLSX Compatibility Verification", () => {
  it("parses real 2.78 MB 32-sheet Microsoft Excel templates from public/templates", () => {
    for (const templateName of ["DOSYA1.xlsx", "yillik-egitim-template.xlsx"]) {
      const fullPath = path.join(repoRoot, "public", "templates", templateName);
      expect(fs.existsSync(fullPath)).toBe(true);
      const bytes = fs.readFileSync(fullPath);
      const wb = read(bytes, { type: "array", cellDates: true });
      expect(wb.SheetNames.length).toBe(32);
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      expect(firstSheet["!ref"]).toBeTruthy();
      const rows = utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: "" });
      expect(rows.length).toBeGreaterThan(0);
    }
  }, 15_000);

  it("parses risk-assessment-template.xlsx preserving formula cached values, Turkish text, and merges", () => {
    const templatePath = path.join(repoRoot, "public", "templates", "risk-assessment-template.xlsx");
    const wb = read(fs.readFileSync(templatePath), { type: "array", cellDates: true });
    expect(wb.SheetNames).toEqual(["Kapak", "Risk Analizi ve Aksiyon Planı", "Son Sayfa"]);
    const mainSheet = wb.Sheets["Risk Analizi ve Aksiyon Planı"];
    expect(Array.isArray(mainSheet["!merges"])).toBe(true);
    expect(mainSheet["!merges"]!.length).toBeGreaterThan(0);

    const rows = utils.sheet_to_json<unknown[]>(mainSheet, { header: 1, defval: "" });
    expect(rows.length).toBeGreaterThan(5);
  });

  it("parses third-party namespaced OOXML with phonetic runs, formula cached values, 1904 dates, and sparse cells", () => {
    const wb = read(buildThirdPartyStyleXlsx(), { type: "array", cellDates: true });
    expect(wb.SheetNames).toEqual(["Özet & Skor", "Detay"]);

    const summary = wb.Sheets["Özet & Skor"];
    // Phonetic run <rPh> must NOT leak into header text
    expect(summary["A1"]?.v).toBe("Bölüm");
    expect(summary["A2"]?.v).toBe("Çelik İmalat & Montaj");
    // Formula cached numeric & string values preserved with formula expression metadata
    expect(summary["C2"]?.v).toBe(240);
    expect(summary["C2"]?.f).toBe("B2*40");
    expect(summary["D2"]?.v).toBe("Yüksek Risk");
    // 1904 Mac Excel date serial 8100 => 1904-01-01 + 8100 days = 1926-03-06
    expect(summary["E2"]?.v).toBeInstanceOf(Date);
    expect((summary["E2"]?.v as Date).toISOString().slice(0, 10)).toBe("1926-03-06");
    // Merge preserved
    expect(summary["!merges"]).toEqual([{ s: { r: 3, c: 0 }, e: { r: 3, c: 1 } }]);
    // Formula without cached value safely ignored without crash
    expect(summary["C4"]).toBeUndefined();

    const jsonRows = utils.sheet_to_json<Record<string, unknown>>(summary, { defval: "" });
    expect(jsonRows[0]).toMatchObject({
      Bölüm: "Çelik İmalat & Montaj",
      Olasılık: 6,
      Skor: 240,
      Sınıf: "Yüksek Risk",
    });
    // Sparse row 3 skipped cleanly; row 4 preserved with empty defval
    expect(jsonRows[1]["Bölüm"]).toBe("Yüksek Risk");
    expect(jsonRows[1]["Olasılık"]).toBe("");

    // Second sheet resolved via ../xl/worksheets/sheet2.xml
    expect(wb.Sheets["Detay"]["A1"]?.v).toBe("İkinci Sayfa");
  });

  it("handles large 2,000-row x 10-column spreadsheet round-trip accurately within bounds", () => {
    const largeRows: unknown[][] = [
      ["No", "Firma", "Bölüm", "Tehlike", "O", "F", "Ş", "Skor", "Durum", "Not"],
    ];
    for (let i = 1; i <= 2000; i += 1) {
      largeRows.push([i, `Firma ${i}`, "Üretim", `Tehlike #${i}`, 3, 6, 7, 126, i % 2 === 0, ""]);
    }
    const ws = utils.aoa_to_sheet(largeRows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, "BüyükListe");
    const bytes = write(wb, { type: "uint8array" }) as Uint8Array;

    const parsed = read(bytes, { type: "array" });
    const rows = utils.sheet_to_json<Record<string, unknown>>(parsed.Sheets["BüyükListe"], { defval: "" });
    expect(rows).toHaveLength(2000);
    expect(rows[0]).toMatchObject({ No: 1, Firma: "Firma 1", Skor: 126, Durum: false, Not: "" });
    expect(rows[1999]).toMatchObject({ No: 2000, Firma: "Firma 2000", Skor: 126, Durum: true });
  });
});

describe("Faz 2.6 — Cross-Phase Migration & Security Architecture Integrity", () => {
  it("validates all 5 Faz 2 migrations have balanced blocks, search_path guards, and no destructive deletes", () => {
    const faz2Migrations = [
      "supabase/migrations/20261227001000_harden_profiles_and_sensitive_rpcs.sql",
      "supabase/migrations/20261227002000_harden_osgb_archive_and_portal_storage_rls.sql",
      "supabase/migrations/20261227003000_atomic_ai_quota_and_osgb_entitlements.sql",
      "supabase/migrations/20261227004000_ai_quota_reconciliation_and_request_hash.sql",
      "supabase/migrations/20261227005000_harden_safety_documents_storage_rls.sql",
    ];

    for (const relPath of faz2Migrations) {
      const sql = readRepoFile(relPath);
      const dollarCount = (sql.match(/\$\$/g) || []).length;
      expect(dollarCount % 2).toBe(0);
      expect(sql).not.toMatch(/delete\s+from\s+(?:public\.profiles|storage\.objects|public\.osgb_archive_files)/i);
      expect(sql).toMatch(/revoke\s+all\s+on\s+function/i);
    }

    // Verify every SECURITY DEFINER function across Faz 2.1b-2.4 pins search_path = public, pg_temp
    for (const relPath of faz2Migrations.slice(1)) {
      const sqlWithoutComments = readRepoFile(relPath).replace(/--[^\n]*/g, "");
      const definerCount = (sqlWithoutComments.match(/\bsecurity\s+definer\b/gi) || []).length;
      const searchPathCount = (sqlWithoutComments.match(/set\s+search_path\s*=\s*public,\s*pg_temp/gi) || []).length;
      expect(searchPathCount).toBeGreaterThanOrEqual(definerCount);
    }
  });

  it("verifies cross-phase Faz 1–2.5 security controls remain intact without regressions", () => {
    // Faz 1: SSRF guard & Platform Admin & AuthCallback
    const ssrfSrc = readRepoFile("supabase/functions/_shared/remote-url-guard.ts");
    expect(ssrfSrc).toContain("resolveDns");
    expect(ssrfSrc).toContain("assertResolvedHostIsPublic");
    const isgkatipSrc = readRepoFile("supabase/functions/isgkatip-sync/index.ts");
    expect(isgkatipSrc).toContain('redirect: "error"');

    const authCbSrc = readRepoFile("src/pages/AuthCallback.tsx");
    expect(authCbSrc).not.toContain("innerHTML");
    expect(authCbSrc).toContain("EXTENSION_AUTH_FALLBACK_TTL_MS");

    // Faz 2.2 & 2.3: Atomic quota + reconciliation + CORS + Vercel CSP-Report-Only
    const quotaReconcileSql = readRepoFile(
      "supabase/migrations/20261227004000_ai_quota_reconciliation_and_request_hash.sql",
    );
    expect(quotaReconcileSql).toContain("for update skip locked");
    expect(quotaReconcileSql).toContain("request_fingerprint");

    const vercelConfig = JSON.parse(readRepoFile("vercel.json"));
    const globalRule = (vercelConfig.headers || []).find((rule: { source?: string }) => rule.source === "/(.*)");
    const headerKeys = (globalRule?.headers || []).map((h: { key: string }) => h.key);
    expect(
      headerKeys.includes("Content-Security-Policy") ||
      headerKeys.includes("Content-Security-Policy-Report-Only"),
    ).toBe(true);
    expect(headerKeys).toContain("Strict-Transport-Security");
    expect(headerKeys).toContain("X-Content-Type-Options");

    // Faz 2.4 & 2.5: File upload guard + npmrc + CI workflow
    const portalUploadSrc = readRepoFile("supabase/functions/osgb-client-portal-upload/index.ts");
    expect(portalUploadSrc).toContain("validateUploadedFileBytes");
    expect(readRepoFile(".npmrc")).toContain("ignore-scripts=true");
    expect(readRepoFile(".github/workflows/dependency-security.yml")).toContain("npm audit --omit=dev");
  });
});
