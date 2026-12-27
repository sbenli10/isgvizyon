import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import PizZip from "pizzip";

const repoRoot = process.cwd();
const sourceArg = process.argv[2];

if (!sourceArg) {
  console.error("Usage: node scripts/import-nace-from-xlsx.mjs <xlsx-file-path>");
  process.exit(1);
}

const sourceFile = path.resolve(sourceArg);
if (!fs.existsSync(sourceFile)) {
  console.error(`XLSX file not found: ${sourceFile}`);
  process.exit(1);
}

const naceDatabasePath = path.join(repoRoot, "src", "utils", "naceDatabase.ts");
const seedSqlPath = path.join(repoRoot, "supabase", "seed_nace_codes.sql");

function unescapeXml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function decodeCol(colStr) {
  let c = 0;
  for (const ch of colStr.toUpperCase()) {
    const code = ch.charCodeAt(0);
    if (code < 65 || code > 90) break;
    c = c * 26 + (code - 64);
  }
  return Math.max(0, c - 1);
}

function readFirstSheetRowsFromXlsx(filePath) {
  const zip = new PizZip(fs.readFileSync(filePath));
  const sharedStringsXml = zip.file("xl/sharedStrings.xml")?.asText() || "";
  const sharedStrings = [];
  for (const siMatch of sharedStringsXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    let text = "";
    for (const tMatch of siMatch[1].matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g)) {
      text += unescapeXml(tMatch[1]);
    }
    sharedStrings.push(text);
  }

  const sheetFile = zip.file("xl/worksheets/sheet1.xml");
  if (!sheetFile) {
    throw new Error("Excel dosyasında okunabilir bir sayfa bulunamadı.");
  }

  const sheetXml = sheetFile.asText();
  const rows = [];
  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowArr = [];
    let runningCol = 0;
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2] || "";
      const refMatch = /\br="([A-Za-z]+)\d+"/.exec(attrs);
      const col = refMatch ? decodeCol(refMatch[1]) : runningCol;
      runningCol = col + 1;
      const typeMatch = /\bt="([^"]+)"/.exec(attrs);
      const cellType = typeMatch ? typeMatch[1] : "";

      let value = "";
      if (cellType === "inlineStr") {
        for (const tMatch of body.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g)) {
          value += unescapeXml(tMatch[1]);
        }
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
        if (vMatch) {
          const rawVal = unescapeXml(vMatch[1]);
          value = cellType === "s" ? (sharedStrings[Number(rawVal)] ?? "") : rawVal;
        }
      }
      while (rowArr.length < col) rowArr.push("");
      rowArr[col] = value;
    }
    if (rowArr.some((cell) => String(cell || "").trim() !== "")) {
      rows.push(rowArr);
    }
  }
  return rows;
}

const rows = readFirstSheetRowsFromXlsx(sourceFile);

const CODE_HEADERS = ["NACE Rev.2 Kodu", "NACE Kodu", "NACE Code", "NACE Rev.2_Altılı Kod"];
const TITLE_HEADERS = ["NACE Rev.2 Tanımı", "NACE Tanımı", "Faaliyet Tanımı", "NACE Rev.2_Altılı Tanım"];
const HAZARD_HEADERS = ["Tehlike Sınıfı", "Tehlike Sinifi"];

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .replaceAll("\n", " ")
    .replaceAll("_", " ")
    .replace(/\s+/g, " ");
}

function findHeaderIndex(headerRow, candidates) {
  const normalizedCandidates = candidates.map((candidate) => normalizeHeader(candidate).toLocaleLowerCase("tr-TR"));
  return headerRow.findIndex((cell) => normalizedCandidates.includes(normalizeHeader(cell).toLocaleLowerCase("tr-TR")));
}

function escapeTs(value) {
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

function escapeSql(value) {
  return value.replaceAll("'", "''");
}

function normalizeHazardClass(value) {
  const normalized = value
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replaceAll("ı", "i");

  if (normalized.includes("çok tehlikeli") || normalized.includes("cok tehlikeli")) return "Çok Tehlikeli";
  if (normalized.includes("tehlikeli") && !normalized.includes("az")) return "Tehlikeli";
  return "Az Tehlikeli";
}

function isValidCode(code) {
  return /^\d{2}(?:\.\d{2}(?:\.\d{2})?)?$/.test(code);
}

const headerRowIndex = rows.findIndex((row) => {
  const cells = Array.isArray(row) ? row : [];
  return (
    findHeaderIndex(cells, CODE_HEADERS) !== -1 &&
    findHeaderIndex(cells, TITLE_HEADERS) !== -1 &&
    findHeaderIndex(cells, HAZARD_HEADERS) !== -1
  );
});

if (headerRowIndex === -1) {
  throw new Error("Excel dosyasında NACE başlık satırı bulunamadı.");
}

const headerRow = rows[headerRowIndex];
const codeIndex = findHeaderIndex(headerRow, CODE_HEADERS);
const titleIndex = findHeaderIndex(headerRow, TITLE_HEADERS);
const hazardIndex = findHeaderIndex(headerRow, HAZARD_HEADERS);

const parsedRows = rows
  .slice(headerRowIndex + 1)
  .map((row) => {
    const cells = Array.isArray(row) ? row : [];
    const code = String(cells[codeIndex] || "").trim();
    const name = String(cells[titleIndex] || "").trim();
    const hazard = normalizeHazardClass(String(cells[hazardIndex] || "").trim());

    return {
      code,
      name,
      hazard_class: hazard,
      industry_sector: name,
    };
  })
  .filter((row) => row.code && row.name && isValidCode(row.code));

const dedupedRows = Array.from(
  parsedRows.reduce((map, row) => {
    if (!map.has(row.code)) {
      map.set(row.code, row);
    }
    return map;
  }, new Map()).values(),
);

if (dedupedRows.length === 0) {
  throw new Error("Excel dosyasından geçerli NACE satırı okunamadı.");
}

const naceDatabaseContent = `// Auto-generated by scripts/import-nace-from-xlsx.mjs
export interface NACECode {
  code: string;
  name: string;
  hazard_class: "Az Tehlikeli" | "Tehlikeli" | "Çok Tehlikeli";
  industry_sector: string;
}

export const NACE_DATABASE: NACECode[] = [
${dedupedRows
  .map(
    (row) =>
      `  { code: "${escapeTs(row.code)}", name: "${escapeTs(row.name)}", hazard_class: "${row.hazard_class}", industry_sector: "${escapeTs(row.industry_sector)}" },`
  )
  .join("\n")}
];

export function searchNACE(query: string): NACECode[] {
  if (!query) return NACE_DATABASE;

  const normalizedQuery = query.toLocaleLowerCase("tr-TR").trim();

  return NACE_DATABASE.filter((nace) => {
    const lowerName = nace.name.toLocaleLowerCase("tr-TR");
    const lowerSector = nace.industry_sector.toLocaleLowerCase("tr-TR");
    return nace.code.includes(query) || lowerName.includes(normalizedQuery) || lowerSector.includes(normalizedQuery);
  });
}
`;

const seedSqlContent = `-- Generated by scripts/import-nace-from-xlsx.mjs
-- Source: ${sourceFile.replaceAll("\\", "/")}

TRUNCATE TABLE public.nace_codes RESTART IDENTITY;

INSERT INTO public.nace_codes (nace_code, nace_title, hazard_class, sector)
VALUES
${dedupedRows
  .map(
    (row) =>
      `('${escapeSql(row.code)}','${escapeSql(row.name)}','${escapeSql(row.hazard_class)}','${escapeSql(row.industry_sector)}')`
  )
  .join(",\n")}
;
`;

fs.writeFileSync(naceDatabasePath, naceDatabaseContent, "utf8");
fs.writeFileSync(seedSqlPath, seedSqlContent, "utf8");

console.log(`Imported ${dedupedRows.length} NACE rows from ${sourceFile}`);
console.log(`Updated: ${naceDatabasePath}`);
console.log(`Updated: ${seedSqlPath}`);
