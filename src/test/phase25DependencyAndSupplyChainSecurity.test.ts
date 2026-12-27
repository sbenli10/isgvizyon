import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import PizZip from "pizzip";
import XLSX, { read, utils, write } from "@/lib/safeSpreadsheet";
import { parseEmployeeExcel } from "@/utils/excelParser";
import { parseCertificateParticipantsExcel } from "@/lib/certificateExcel";

const repoRoot = path.resolve(__dirname, "../..");
const readRepoFile = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

function buildSyntheticZip(
  entries: Array<{
    name: string;
    compressedSize?: number;
    uncompressedSize?: number;
    payload?: Uint8Array;
  }>,
): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const payload = entry.payload ?? new Uint8Array([0x41, 0x42]);
    const compSize = entry.compressedSize ?? payload.byteLength;
    const uncompSize = entry.uncompressedSize ?? payload.byteLength;

    const localHeader = new Uint8Array(30 + nameBytes.length + payload.length);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint32(18, compSize, true);
    localView.setUint32(22, uncompSize, true);
    localView.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);
    localHeader.set(payload, 30 + nameBytes.length);
    localParts.push(localHeader);

    const cdHeader = new Uint8Array(46 + nameBytes.length);
    const cdView = new DataView(cdHeader.buffer);
    cdView.setUint32(0, 0x02014b50, true);
    cdView.setUint16(4, 20, true);
    cdView.setUint16(6, 20, true);
    cdView.setUint32(20, compSize, true);
    cdView.setUint32(24, uncompSize, true);
    cdView.setUint16(28, nameBytes.length, true);
    cdView.setUint32(42, offset, true);
    cdHeader.set(nameBytes, 46);
    cdParts.push(cdHeader);

    offset += localHeader.byteLength;
  }

  const cdOffset = offset;
  const cdSize = cdParts.reduce((sum, part) => sum + part.byteLength, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, cdSize, true);
  eocdView.setUint32(16, cdOffset, true);

  const out = new Uint8Array(cdOffset + cdSize + eocd.byteLength);
  let cursor = 0;
  for (const part of [...localParts, ...cdParts, eocd]) {
    out.set(part, cursor);
    cursor += part.byteLength;
  }
  return out;
}

describe("Faz 2.5 — Safe Spreadsheet Engine (Replacement for vulnerable xlsx@0.18.5)", () => {
  it("round-trips styled XLSX workbooks with Turkish text, numbers, booleans, dates, merges, and layouts", () => {
    const ws = utils.aoa_to_sheet([
      ["KURUMSAL RİSK ANALİZİ", "", ""],
      ["Şube", "Skor", "Aktif", "Tarih"],
      ["Üretim & Çelik İşleri", 240, true, new Date("2026-06-15T00:00:00Z")],
    ]);
    ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
    ws["!cols"] = [{ wch: 28 }, { wch: 12 }, { wch: 10 }, { wch: 16 }];
    ws["!rows"] = [{ hpt: 28 }, { hpt: 22 }, { hpt: 20 }];
    ws["!autofilter"] = { ref: "A2:D3" };
    ws["A1"].s = {
      font: { bold: true, sz: 14, color: { rgb: "FFFFFF" } },
      fill: { fgColor: { rgb: "0F172A" } },
      alignment: { horizontal: "center", vertical: "center" },
    };

    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, "Risk Analizi");

    const bytes = write(wb, { type: "uint8array" }) as Uint8Array;
    expect(bytes.byteLength).toBeGreaterThan(200);

    // Verify styles.xml includes our compiled fill & font
    const zip = new PizZip(bytes);
    const stylesXml = zip.file("xl/styles.xml")?.asText() || "";
    expect(stylesXml).toContain("FF0F172A");
    expect(stylesXml).toContain("FFFFFFFF");

    const parsed = read(bytes, { type: "array", cellDates: true });
    expect(parsed.SheetNames).toEqual(["Risk Analizi"]);
    const parsedSheet = parsed.Sheets["Risk Analizi"];
    expect(parsedSheet["!merges"]).toEqual([{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }]);
    expect(parsedSheet["!autofilter"]).toEqual({ ref: "A2:D3" });

    const aoa = utils.sheet_to_json<unknown[]>(parsedSheet, { header: 1, defval: "" });
    expect(aoa[0][0]).toBe("KURUMSAL RİSK ANALİZİ");
    expect(aoa[2][0]).toBe("Üretim & Çelik İşleri");
    expect(aoa[2][1]).toBe(240);
    expect(aoa[2][2]).toBe(true);
    expect(aoa[2][3]).toBeInstanceOf(Date);
  });

  it("reads the converted risk-assessment-template.xlsx cleanly without legacy .xls dependency", () => {
    const templatePath = path.join(repoRoot, "public", "templates", "risk-assessment-template.xlsx");
    expect(fs.existsSync(templatePath)).toBe(true);
    const templateBytes = fs.readFileSync(templatePath);
    const wb = read(templateBytes, { type: "array", cellDates: true });
    expect(wb.SheetNames).toContain("Risk Analizi ve Aksiyon Planı");
    const sheet = wb.Sheets["Risk Analizi ve Aksiyon Planı"];
    expect(sheet["!ref"]).toBeTruthy();
  });

  it("preserves parseEmployeeExcel and parseCertificateParticipantsExcel import flows", async () => {
    const empSheet = utils.json_to_sheet([
      {
        "Adı Soyadı": "Ahmet Yılmaz",
        "TC Kimlik No": "12345678901",
        "Görev": "Bakım Teknisyeni",
        "Departman": "Üretim",
        "İşe Giriş Tarihi": "15.03.2025",
      },
    ]);
    const empWb = utils.book_new();
    utils.book_append_sheet(empWb, empSheet, "Calisanlar");
    const empBytes = write(empWb, { type: "uint8array" }) as Uint8Array;
    const empFile = new File([empBytes.buffer as ArrayBuffer], "calisanlar.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const employees = await parseEmployeeExcel(empFile);
    expect(employees).toHaveLength(1);
    expect(employees[0]).toMatchObject({
      first_name: "Ahmet",
      last_name: "Yılmaz",
      tc_number: "12345678901",
      job_title: "Bakım Teknisyeni",
      department: "Üretim",
      start_date: "2025-03-15",
    });

    const certSheet = utils.json_to_sheet([
      { name: "Ayşe Demir", tc_no: "10987654321", job_title: "Operatör" },
    ]);
    const certWb = utils.book_new();
    utils.book_append_sheet(certWb, certSheet, "Katılımcılar");
    const certBytes = write(certWb, { type: "uint8array" }) as Uint8Array;
    const certFile = new File([certBytes.buffer as ArrayBuffer], "katilimcilar.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const participants = await parseCertificateParticipantsExcel(certFile);
    expect(participants).toEqual([
      { name: "Ayşe Demir", tc_no: "10987654321", job_title: "Operatör" },
    ]);
  });

  it("blocks prototype pollution, legacy .xls, ZIP bombs, macros, and disguised HTML", () => {
    // 1) Prototype pollution via malicious headers
    const pollutedSheet = utils.aoa_to_sheet([
      ["__proto__", "constructor", "prototype", "safe_col"],
      ["polluted", "bad", "bad2", "ok"],
    ]);
    const rows = utils.sheet_to_json<Record<string, unknown>>(pollutedSheet);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(rows[0], "__proto__")).toBe(false);
    expect(rows[0].safe_col).toBe("ok");

    // 2) Legacy binary .xls (OLE2) rejected cleanly
    const ole2Header = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
    expect(() => read(ole2Header, { type: "array" })).toThrow(/\.xls/i);

    // 3) OOXML ZIP bomb rejected before unpacking
    const zipBomb = buildSyntheticZip([
      { name: "[Content_Types].xml", compressedSize: 10, uncompressedSize: 10 },
      { name: "xl/workbook.xml", compressedSize: 100, uncompressedSize: 60 * 1024 * 1024 },
    ]);
    expect(() => read(zipBomb, { type: "array" })).toThrow(/boyut|sınır/i);

    // 4) Office macro workbook rejected
    const macroXlsx = buildSyntheticZip([
      { name: "[Content_Types].xml" },
      { name: "xl/workbook.xml" },
      { name: "xl/vbaProject.bin" },
    ]);
    expect(() => read(macroXlsx, { type: "array" })).toThrow(/makro/i);

    // 5) ZIP path traversal rejected
    const traversalXlsx = buildSyntheticZip([
      { name: "[Content_Types].xml" },
      { name: "xl/workbook.xml" },
      { name: "../evil.xml" },
    ]);
    expect(() => read(traversalXlsx, { type: "array" })).toThrow(/güvensiz/i);

    // 6) Disguised HTML rejected
    const htmlBytes = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    expect(() => read(htmlBytes, { type: "array" })).toThrow();

    // 7) Default export shape matches legacy XLSX import usage
    expect(typeof XLSX.read).toBe("function");
    expect(typeof XLSX.writeFile).toBe("function");
    expect(typeof XLSX.utils.sheet_to_json).toBe("function");
  });
});

describe("Faz 2.5 — Dependency, Lockfile, Deno Pinning & Supply-Chain Hardening", () => {
  it("removes xlsx, xlsx-js-style, and unused packages from package.json and lockfile", () => {
    const pkg = JSON.parse(readRepoFile("package.json"));
    const lock = JSON.parse(readRepoFile("package-lock.json"));

    const removedDeps = [
      "xlsx",
      "xlsx-js-style",
      "@google/generative-ai",
      "@hookform/resolvers",
      "fabric-history",
      "framer-motion",
      "ua-parser-js",
    ];
    for (const dep of removedDeps) {
      expect(pkg.dependencies[dep]).toBeUndefined();
      expect(lock.packages?.[`node_modules/${dep}`]).toBeUndefined();
    }

    expect(pkg.devDependencies["@types/xlsx"]).toBeUndefined();
    expect(pkg.devDependencies["@types/ua-parser-js"]).toBeUndefined();

    // Direct dependency for jszip & pizzip (no phantom dependency)
    expect(pkg.dependencies["jszip"]).toBeTruthy();
    expect(pkg.dependencies["pizzip"]).toBeTruthy();

    // Core major versions preserved (no unnecessary major jumps)
    expect(pkg.dependencies["react"]).toMatch(/^\^18\./);
    expect(pkg.devDependencies["vite"]).toMatch(/^\^5\./);
    expect(pkg.devDependencies["typescript"]).toMatch(/^\^5\.8\./);
    expect(pkg.dependencies["@supabase/supabase-js"]).toMatch(/^\^2\./);

    // Every resolved package URL in package-lock.json must come from official npm registry
    const nonRegistry = Object.entries<any>(lock.packages || {})
      .filter(([key, val]) => key && val?.resolved && !String(val.resolved).startsWith("https://registry.npmjs.org/"));
    expect(nonRegistry).toEqual([]);
  });

  it("ensures zero src/ or scripts/ files still import legacy xlsx packages", () => {
    const walk = (dir: string, out: string[] = []): string[] => {
      if (!fs.existsSync(dir)) return out;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", "dist", ".git"].includes(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(full);
      }
      return out;
    };

    const sourceFiles = [...walk(path.join(repoRoot, "src")), ...walk(path.join(repoRoot, "scripts"))];
    const offending: string[] = [];
    for (const file of sourceFiles) {
      if (file.endsWith("phase25DependencyAndSupplyChainSecurity.test.ts")) continue;
      const content = fs.readFileSync(file, "utf8");
      if (/(?:from\s+|import\s*\(\s*)["'](?:xlsx|xlsx-js-style)["']/.test(content)) {
        offending.push(path.relative(repoRoot, file));
      }
    }
    expect(offending).toEqual([]);
  });

  it("pins all Supabase Edge Function remote module imports and hardens npmrc, vite dev host, and CI", () => {
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else if (entry.name.endsWith(".ts")) out.push(full);
      }
      return out;
    };

    const edgeFiles = walk(path.join(repoRoot, "supabase", "functions"));
    const unpinned: string[] = [];
    const untrustedHosts: string[] = [];

    for (const file of edgeFiles) {
      const content = fs.readFileSync(file, "utf8");
      for (const match of content.matchAll(/(?:from\s+|import\s+)["'](https?:\/\/[^"']+)["']/g)) {
        const url = match[1];
        const parsed = new URL(url);
        if (!["deno.land", "esm.sh"].includes(parsed.hostname)) {
          untrustedHosts.push(`${path.relative(repoRoot, file)} -> ${url}`);
        }
        // Reject floating major-only imports like @supabase/supabase-js@2
        if (/@\d+(?:$|\?|\/)/.test(url)) {
          unpinned.push(`${path.relative(repoRoot, file)} -> ${url}`);
        }
      }
    }

    expect(untrustedHosts).toEqual([]);
    expect(unpinned).toEqual([]);

    const npmrc = readRepoFile(".npmrc");
    expect(npmrc).toContain("ignore-scripts=true");
    expect(npmrc).toContain("audit=true");

    const viteConfig = readRepoFile("vite.config.ts");
    expect(viteConfig).toContain('host: "127.0.0.1"');
    expect(viteConfig).not.toContain('host: "::"');

    const ciWorkflow = readRepoFile(".github/workflows/dependency-security.yml");
    expect(ciWorkflow).toContain("npm ci --ignore-scripts");
    expect(ciWorkflow).toContain("npm audit --omit=dev --audit-level=high");
  });
});
