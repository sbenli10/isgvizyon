import PizZip from "pizzip";
import { stripXmlControlCharacters } from "@/lib/formatters";

export interface CellAddress {
  r: number;
  c: number;
}

export interface Range {
  s: CellAddress;
  e: CellAddress;
}

export interface CellStyle {
  font?: {
    name?: string;
    sz?: number;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    color?: { rgb?: string };
  };
  fill?: {
    patternType?: string;
    fgColor?: { rgb?: string };
    bgColor?: { rgb?: string };
  };
  border?: {
    top?: { style?: string; color?: { rgb?: string } };
    bottom?: { style?: string; color?: { rgb?: string } };
    left?: { style?: string; color?: { rgb?: string } };
    right?: { style?: string; color?: { rgb?: string } };
  };
  alignment?: {
    horizontal?: string;
    vertical?: string;
    wrapText?: boolean;
  };
}

export interface CellObject {
  t?: "s" | "n" | "b" | "d" | "e" | "z";
  v?: unknown;
  w?: string;
  z?: string;
  f?: string;
  s?: CellStyle;
}

export interface ColInfo {
  wch?: number;
  wpx?: number;
  width?: number;
  hidden?: boolean;
}

export interface RowInfo {
  hpt?: number;
  hpx?: number;
  hidden?: boolean;
}

export interface WorkSheet {
  [address: string]: any;
  "!ref"?: string;
  "!cols"?: ColInfo[];
  "!rows"?: RowInfo[];
  "!merges"?: Range[];
  "!autofilter"?: { ref: string };
  "!freeze"?: { xSplit?: number; ySplit?: number };
}

export interface WorkBook {
  SheetNames: string[];
  Sheets: Record<string, WorkSheet>;
}

export interface ParsingOptions {
  type?: "array" | "buffer" | "binary" | "base64" | "string";
  cellDates?: boolean;
  cellStyles?: boolean;
  raw?: boolean;
}

export interface WritingOptions {
  type?: "array" | "uint8array" | "buffer" | "base64";
  bookType?: "xlsx";
}

export interface Sheet2JSONOpts {
  header?: 1 | "A" | string[];
  range?: number | string | Range;
  blankrows?: boolean;
  defval?: unknown;
  raw?: boolean;
}

export interface JSON2SheetOpts {
  header?: string[];
  origin?: string | CellAddress | number;
  skipHeader?: boolean;
}

export interface AOA2SheetOpts {
  origin?: string | CellAddress | number;
}

const MAX_SPREADSHEET_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_ZIP_ENTRIES = 500;
const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_ZIP_COMPRESSION_RATIO = 100;
const RATIO_CHECK_MIN_UNCOMPRESSED = 1024 * 1024; // 1 MB
const MAX_SHEET_ROWS = 50_000;
const MAX_SHEET_CELLS = 500_000;

const FORBIDDEN_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const BUILTIN_DATE_FMT_IDS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57,
]);

const EXCEL_EPOCH_1900_UTC_MS = Date.UTC(1899, 11, 30);
const EXCEL_EPOCH_1904_UTC_MS = Date.UTC(1904, 0, 1);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isSafeKey(key: string): boolean {
  return Boolean(key) && !FORBIDDEN_OBJECT_KEYS.has(key);
}

function setSafeProperty(target: Record<string, unknown>, key: string, value: unknown): void {
  if (!isSafeKey(key)) return;
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

function encodeCol(col: number): string {
  let c = Math.max(0, Math.floor(col));
  let s = "";
  while (c >= 0) {
    s = String.fromCharCode((c % 26) + 65) + s;
    c = Math.floor(c / 26) - 1;
  }
  return s;
}

function decodeCol(colStr: string): number {
  let c = 0;
  const upper = colStr.toUpperCase();
  for (let i = 0; i < upper.length; i += 1) {
    const code = upper.charCodeAt(i);
    if (code < 65 || code > 90) break;
    c = c * 26 + (code - 64);
  }
  return Math.max(0, c - 1);
}

function encodeCell(cell: CellAddress): string {
  return `${encodeCol(cell.c)}${Math.max(0, Math.floor(cell.r)) + 1}`;
}

function decodeCell(address: string): CellAddress {
  const match = /^([A-Za-z]+)(\d+)$/.exec(address.trim());
  if (!match) return { r: 0, c: 0 };
  return {
    c: decodeCol(match[1]),
    r: Math.max(0, Number.parseInt(match[2], 10) - 1),
  };
}

function encodeRange(s: CellAddress | Range, e?: CellAddress): string {
  if ("s" in s && "e" in s) {
    return `${encodeCell(s.s)}:${encodeCell(s.e)}`;
  }
  return `${encodeCell(s)}:${encodeCell(e || s)}`;
}

function decodeRange(rangeStr: string): Range {
  const parts = String(rangeStr || "A1").split(":");
  const start = decodeCell(parts[0]);
  const end = parts[1] ? decodeCell(parts[1]) : { ...start };
  return {
    s: { r: Math.min(start.r, end.r), c: Math.min(start.c, end.c) },
    e: { r: Math.max(start.r, end.r), c: Math.max(start.c, end.c) },
  };
}

function normalizeOrigin(origin?: string | CellAddress | number): CellAddress {
  if (origin === undefined || origin === null) return { r: 0, c: 0 };
  if (typeof origin === "string") return decodeCell(origin);
  if (typeof origin === "number") return { r: Math.max(0, origin), c: 0 };
  return { r: Math.max(0, origin.r), c: Math.max(0, origin.c) };
}

function escapeXml(value: string): string {
  return stripXmlControlCharacters(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function unescapeXml(value: string): string {
  if (!value.includes("&")) return value;
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_m, entity: string) => {
    switch (entity) {
      case "amp":
        return "&";
      case "lt":
        return "<";
      case "gt":
        return ">";
      case "quot":
        return '"';
      case "apos":
        return "'";
      default:
        if (entity.startsWith("#x") || entity.startsWith("#X")) {
          const cp = Number.parseInt(entity.slice(2), 16);
          return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
        }
        if (entity.startsWith("#")) {
          const cp = Number.parseInt(entity.slice(1), 10);
          return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
        }
        return "";
    }
  });
}

function parseXmlAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = Object.create(null);
  const regex = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrText)) !== null) {
    const name = match[1];
    if (isSafeKey(name)) {
      attrs[name] = unescapeXml(match[2] ?? match[3] ?? "");
    }
  }
  return attrs;
}

function excelSerialToDate(serial: number, date1904 = false): Date {
  const epoch = date1904 ? EXCEL_EPOCH_1904_UTC_MS : EXCEL_EPOCH_1900_UTC_MS;
  return new Date(epoch + Math.round(serial * MS_PER_DAY));
}

function dateToExcelSerial(date: Date): number {
  return (date.getTime() - EXCEL_EPOCH_1900_UTC_MS) / MS_PER_DAY;
}

function toUint8Array(data: unknown, opts?: ParsingOptions): Uint8Array {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (Array.isArray(data)) return Uint8Array.from(data);
  if (typeof data === "string") {
    if (opts?.type === "base64") {
      if (typeof atob === "function") {
        const bin = atob(data);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
        return out;
      }
      if (typeof Buffer !== "undefined") {
        return new Uint8Array(Buffer.from(data, "base64"));
      }
    }
    if (opts?.type === "binary") {
      const out = new Uint8Array(data.length);
      for (let i = 0; i < data.length; i += 1) out[i] = data.charCodeAt(i) & 0xff;
      return out;
    }
    return new TextEncoder().encode(data);
  }
  throw new Error("Desteklenmeyen Excel veri kaynağı.");
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function assertSafeXlsxArchive(bytes: Uint8Array): void {
  if (bytes.byteLength === 0) {
    throw new Error("Boş Excel dosyası okunamaz.");
  }
  if (bytes.byteLength > MAX_SPREADSHEET_BYTES) {
    throw new Error("Excel dosyası 20 MB güvenlik sınırını aşıyor.");
  }

  // Legacy binary .xls (OLE2 Compound File)
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1
  ) {
    throw new Error(
      "Eski .xls dosya biçimi güvenlik nedeniyle desteklenmiyor. Lütfen dosyayı Excel'de .xlsx olarak kaydedip tekrar yükleyin.",
    );
  }

  if (
    bytes.byteLength < 22 ||
    bytes[0] !== 0x50 ||
    bytes[1] !== 0x4b ||
    bytes[2] !== 0x03 ||
    bytes[3] !== 0x04
  ) {
    throw new Error("Geçersiz .xlsx dosya imzası.");
  }

  let eocdOffset = -1;
  const searchStart = Math.max(0, bytes.byteLength - 65_557);
  for (let i = bytes.byteLength - 22; i >= searchStart; i -= 1) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Bozuk veya eksik .xlsx arşivi.");
  }

  const totalEntries = readUint16LE(bytes, eocdOffset + 10);
  const cdSize = readUint32LE(bytes, eocdOffset + 12);
  const cdOffset = readUint32LE(bytes, eocdOffset + 16);

  if (totalEntries === 0 || totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error("Excel arşivindeki dosya sayısı güvenlik sınırını aşıyor.");
  }
  if (cdOffset + cdSize > bytes.byteLength) {
    throw new Error("Bozuk .xlsx arşiv dizini.");
  }

  const decoder = new TextDecoder("utf-8", { fatal: false });
  let cursor = cdOffset;
  let totalCompressed = 0;
  let totalUncompressed = 0;
  let hasContentTypes = false;
  let hasXlEntry = false;

  for (let i = 0; i < totalEntries; i += 1) {
    if (
      cursor + 46 > bytes.byteLength ||
      bytes[cursor] !== 0x50 ||
      bytes[cursor + 1] !== 0x4b ||
      bytes[cursor + 2] !== 0x01 ||
      bytes[cursor + 3] !== 0x02
    ) {
      throw new Error("Geçersiz .xlsx arşiv girdisi.");
    }

    const compressedSize = readUint32LE(bytes, cursor + 20);
    const uncompressedSize = readUint32LE(bytes, cursor + 24);
    const nameLen = readUint16LE(bytes, cursor + 28);
    const extraLen = readUint16LE(bytes, cursor + 30);
    const commentLen = readUint16LE(bytes, cursor + 32);

    if (cursor + 46 + nameLen > bytes.byteLength) {
      throw new Error("Bozuk .xlsx girdi başlığı.");
    }

    const entryName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    const lowerName = entryName.toLowerCase();

    if (entryName.startsWith("/") || entryName.includes("\\") || /(^|\/)\.\.(\/|$)/.test(entryName)) {
      throw new Error("Excel arşivi güvensiz dosya yolu içeriyor.");
    }
    if (lowerName.endsWith("vbaproject.bin") || lowerName.includes("/activex/")) {
      throw new Error("Makro içeren Excel dosyaları güvenlik nedeniyle desteklenmiyor.");
    }
    if (lowerName === "[content_types].xml") hasContentTypes = true;
    if (lowerName.startsWith("xl/")) hasXlEntry = true;

    totalCompressed += compressedSize;
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error("Excel arşivinin açılmış boyutu güvenlik sınırını aşıyor.");
    }

    cursor += 46 + nameLen + extraLen + commentLen;
  }

  if (
    totalUncompressed >= RATIO_CHECK_MIN_UNCOMPRESSED &&
    totalCompressed > 0 &&
    totalUncompressed / totalCompressed > MAX_ZIP_COMPRESSION_RATIO
  ) {
    throw new Error("Olağandışı sıkıştırma oranına sahip Excel dosyası reddedildi.");
  }

  if (!hasContentTypes || !hasXlEntry) {
    throw new Error("Dosya geçerli bir Excel (.xlsx) çalışma kitabı değil.");
  }
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<(?:[A-Za-z0-9_]+:)?si\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?si>/g;
  const rPhRegex = /<(?:[A-Za-z0-9_]+:)?rPh\b[^>]*>[\s\S]*?<\/(?:[A-Za-z0-9_]+:)?rPh>/g;
  const tRegex = /<(?:[A-Za-z0-9_]+:)?t(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?t>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const inner = siMatch[1].replace(rPhRegex, "");
    let combined = "";
    tRegex.lastIndex = 0;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      combined += unescapeXml(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function isCustomDateFormatCode(formatCode: string): boolean {
  const stripped = formatCode.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").toLowerCase();
  return /[dyms]/.test(stripped) && !/[#0?]/.test(stripped.replace(/ss\.0+/, ""));
}

function parseDateStyleIndices(stylesXml?: string | null): Set<number> {
  const dateStyleIndices = new Set<number>();
  if (!stylesXml) return dateStyleIndices;

  const customDateFmtIds = new Set<number>();
  const numFmtRegex = /<(?:[A-Za-z0-9_]+:)?numFmt\s+([^>]*?)\/?>/g;
  let nfMatch: RegExpExecArray | null;
  while ((nfMatch = numFmtRegex.exec(stylesXml)) !== null) {
    const attrs = parseXmlAttributes(nfMatch[1]);
    const id = Number.parseInt(attrs.numFmtId || "", 10);
    if (Number.isFinite(id) && attrs.formatCode && isCustomDateFormatCode(attrs.formatCode)) {
      customDateFmtIds.add(id);
    }
  }

  const cellXfsMatch = /<(?:[A-Za-z0-9_]+:)?cellXfs\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?cellXfs>/.exec(stylesXml);
  if (!cellXfsMatch) return dateStyleIndices;

  const xfRegex = /<(?:[A-Za-z0-9_]+:)?xf\b([^>]*?)(?:\/>|>[\s\S]*?<\/(?:[A-Za-z0-9_]+:)?xf>)/g;
  let xfIndex = 0;
  let xfMatch: RegExpExecArray | null;
  while ((xfMatch = xfRegex.exec(cellXfsMatch[1])) !== null) {
    const attrs = parseXmlAttributes(xfMatch[1]);
    const numFmtId = Number.parseInt(attrs.numFmtId || "", 10);
    if (BUILTIN_DATE_FMT_IDS.has(numFmtId) || customDateFmtIds.has(numFmtId)) {
      dateStyleIndices.add(xfIndex);
    }
    xfIndex += 1;
  }

  return dateStyleIndices;
}

function parseRelationships(relsXml?: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!relsXml) return map;
  const relRegex = /<(?:[A-Za-z0-9_]+:)?Relationship\s+([^>]*?)\/?>/g;
  let match: RegExpExecArray | null;
  while ((match = relRegex.exec(relsXml)) !== null) {
    const attrs = parseXmlAttributes(match[1]);
    if (attrs.Id && attrs.Target) {
      map.set(attrs.Id, attrs.Target);
    }
  }
  return map;
}

function resolveWorkbookTarget(target: string): string {
  const normalized = target.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = (normalized.startsWith("xl/") ? normalized : `xl/${normalized}`).split("/");
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (resolved.length > 0) resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join("/");
}

function parseWorksheetXml(
  xml: string,
  sharedStrings: string[],
  dateStyleIndices: Set<number>,
  opts?: ParsingOptions,
  date1904 = false,
): WorkSheet {
  const ws: WorkSheet = {};
  let minR = Infinity;
  let minC = Infinity;
  let maxR = -1;
  let maxC = -1;
  let cellCount = 0;
  let rowCount = 0;

  // Columns
  const colsMatch = /<(?:[A-Za-z0-9_]+:)?cols\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?cols>/.exec(xml);
  if (colsMatch) {
    const cols: ColInfo[] = [];
    const colRegex = /<(?:[A-Za-z0-9_]+:)?col\s+([^>]*?)\/?>/g;
    let colMatch: RegExpExecArray | null;
    while ((colMatch = colRegex.exec(colsMatch[1])) !== null) {
      const attrs = parseXmlAttributes(colMatch[1]);
      const min = Number.parseInt(attrs.min || "1", 10);
      const max = Number.parseInt(attrs.max || String(min), 10);
      const width = Number.parseFloat(attrs.width || "");
      for (let idx = min - 1; idx < Math.min(max, 200); idx += 1) {
        if (idx >= 0) {
          cols[idx] = Number.isFinite(width) ? { wch: width } : {};
        }
      }
    }
    if (cols.length > 0) ws["!cols"] = cols;
  }

  // Rows & Cells
  const rowsInfo: RowInfo[] = [];
  const sheetDataMatch = /<(?:[A-Za-z0-9_]+:)?sheetData\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?sheetData>/.exec(xml);
  if (sheetDataMatch) {
    const rowRegex = /<(?:[A-Za-z0-9_]+:)?row\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?row>/g;
    const cellRegex = /<(?:[A-Za-z0-9_]+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?c>)/g;
    let rowMatch: RegExpExecArray | null;
    let runningRowIndex = 0;

    while ((rowMatch = rowRegex.exec(sheetDataMatch[1])) !== null) {
      rowCount += 1;
      if (rowCount > MAX_SHEET_ROWS) {
        throw new Error(`Excel sayfası maksimum satır sınırını (${MAX_SHEET_ROWS}) aşıyor.`);
      }

      const rowAttrs = parseXmlAttributes(rowMatch[1]);
      const rowIndex = rowAttrs.r ? Math.max(0, Number.parseInt(rowAttrs.r, 10) - 1) : runningRowIndex;
      runningRowIndex = rowIndex + 1;

      if (rowAttrs.ht) {
        const hpt = Number.parseFloat(rowAttrs.ht);
        if (Number.isFinite(hpt)) {
          rowsInfo[rowIndex] = { hpt };
        }
      }

      cellRegex.lastIndex = 0;
      let cellMatch: RegExpExecArray | null;
      let runningColIndex = 0;

      while ((cellMatch = cellRegex.exec(rowMatch[2])) !== null) {
        cellCount += 1;
        if (cellCount > MAX_SHEET_CELLS) {
          throw new Error(`Excel sayfası maksimum hücre sınırını (${MAX_SHEET_CELLS}) aşıyor.`);
        }

        const cAttrs = parseXmlAttributes(cellMatch[1]);
        const cBody = cellMatch[2] || "";
        const addr = cAttrs.r ? decodeCell(cAttrs.r) : { r: rowIndex, c: runningColIndex };
        runningColIndex = addr.c + 1;

        const cellType = cAttrs.t || "";
        const styleIdx = cAttrs.s ? Number.parseInt(cAttrs.s, 10) : -1;
        const fMatch = /<(?:[A-Za-z0-9_]+:)?f\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?f>/.exec(cBody);
        const formulaExpr = fMatch ? unescapeXml(fMatch[1]) : undefined;
        let cellObj: CellObject | null = null;

        if (cellType === "inlineStr") {
          const tRegex = /<(?:[A-Za-z0-9_]+:)?t(?:\s+[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?t>/g;
          let text = "";
          let tMatch: RegExpExecArray | null;
          while ((tMatch = tRegex.exec(cBody)) !== null) {
            text += unescapeXml(tMatch[1]);
          }
          cellObj = { t: "s", v: text, w: text };
        } else {
          const vMatch = /<(?:[A-Za-z0-9_]+:)?v\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?v>/.exec(cBody);
          if (vMatch) {
            const rawVal = unescapeXml(vMatch[1]);
            if (cellType === "s") {
              const idx = Number.parseInt(rawVal, 10);
              const str = sharedStrings[idx] ?? "";
              cellObj = { t: "s", v: str, w: str };
            } else if (cellType === "str") {
              cellObj = { t: "s", v: rawVal, w: rawVal };
            } else if (cellType === "b") {
              const boolVal = rawVal === "1" || rawVal.toLowerCase() === "true";
              cellObj = { t: "b", v: boolVal, w: boolVal ? "TRUE" : "FALSE" };
            } else if (cellType === "e") {
              cellObj = { t: "e", v: rawVal, w: rawVal };
            } else if (cellType === "d") {
              const parsed = new Date(rawVal);
              if (opts?.cellDates && !Number.isNaN(parsed.getTime())) {
                cellObj = { t: "d", v: parsed, w: rawVal };
              } else {
                cellObj = { t: "s", v: rawVal, w: rawVal };
              }
            } else {
              const numVal = Number(rawVal);
              if (Number.isFinite(numVal)) {
                if (opts?.cellDates && styleIdx >= 0 && dateStyleIndices.has(styleIdx)) {
                  const dateVal = excelSerialToDate(numVal, date1904);
                  cellObj = { t: "d", v: dateVal, w: dateVal.toISOString().slice(0, 10) };
                } else {
                  cellObj = { t: "n", v: numVal, w: rawVal };
                }
              } else {
                cellObj = { t: "s", v: rawVal, w: rawVal };
              }
            }
          }
        }

        if (cellObj) {
          if (formulaExpr) cellObj.f = formulaExpr;
          const address = encodeCell(addr);
          ws[address] = cellObj;
          if (addr.r < minR) minR = addr.r;
          if (addr.c < minC) minC = addr.c;
          if (addr.r > maxR) maxR = addr.r;
          if (addr.c > maxC) maxC = addr.c;
        }
      }
    }
  }

  if (rowsInfo.length > 0) ws["!rows"] = rowsInfo;

  // Merges
  const mergesMatch = /<(?:[A-Za-z0-9_]+:)?mergeCells\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_]+:)?mergeCells>/.exec(xml);
  if (mergesMatch) {
    const merges: Range[] = [];
    const mergeRegex = /<(?:[A-Za-z0-9_]+:)?mergeCell\s+([^>]*?)\/?>/g;
    let mMatch: RegExpExecArray | null;
    while ((mMatch = mergeRegex.exec(mergesMatch[1])) !== null) {
      const attrs = parseXmlAttributes(mMatch[1]);
      if (attrs.ref) merges.push(decodeRange(attrs.ref));
    }
    if (merges.length > 0) ws["!merges"] = merges;
  }

  // AutoFilter
  const afMatch = /<(?:[A-Za-z0-9_]+:)?autoFilter\s+([^>]*?)\/?>/.exec(xml);
  if (afMatch) {
    const attrs = parseXmlAttributes(afMatch[1]);
    if (attrs.ref) ws["!autofilter"] = { ref: attrs.ref };
  }

  if (maxR >= 0 && maxC >= 0) {
    ws["!ref"] = encodeRange({ r: minR, c: minC }, { r: maxR, c: maxC });
  } else {
    const dimMatch = /<(?:[A-Za-z0-9_]+:)?dimension\s+([^>]*?)\/?>/.exec(xml);
    if (dimMatch) {
      const attrs = parseXmlAttributes(dimMatch[1]);
      if (attrs.ref) ws["!ref"] = attrs.ref;
    }
  }

  return ws;
}

function parseCsvFallback(bytes: Uint8Array): WorkBook {
  const text = new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const delimiter = firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
      if (rows.length >= MAX_SHEET_ROWS) break;
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const ws = aoaToSheet(rows);
  const wb = bookNew();
  bookAppendSheet(wb, ws, "Sheet1");
  return wb;
}

export function read(data: unknown, opts?: ParsingOptions): WorkBook {
  const bytes = toUint8Array(data, opts);
  if (bytes.byteLength === 0) {
    throw new Error("Boş dosya okunamaz.");
  }
  if (bytes.byteLength > MAX_SPREADSHEET_BYTES) {
    throw new Error("Dosya 20 MB güvenlik sınırını aşıyor.");
  }

  // Plain CSV text fallback (when not ZIP and not OLE2 binary .xls)
  const isZip =
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;
  const isOle2 =
    bytes.byteLength >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;

  if (!isZip && !isOle2) {
    // Reject obvious binary/HTML/script files
    const sample = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 512));
    if (/^\s*<(?:!doctype|html|script|svg|xml|\?xml)/i.test(sample) || bytes.subarray(0, 256).includes(0)) {
      throw new Error("Geçersiz Excel (.xlsx) dosya biçimi.");
    }
    return parseCsvFallback(bytes);
  }

  assertSafeXlsxArchive(bytes);

  const zip = new PizZip(bytes);
  const workbookEntry = zip.file("xl/workbook.xml");
  if (!workbookEntry) {
    throw new Error("Excel çalışma kitabı (xl/workbook.xml) bulunamadı.");
  }

  const workbookXml = workbookEntry.asText();
  const date1904 = /<(?:[A-Za-z0-9_]+:)?workbookPr\b[^>]*\bdate1904\s*=\s*["'](?:1|true)["']/i.test(workbookXml);
  const relsXml = zip.file("xl/_rels/workbook.xml.rels")?.asText() || null;
  const relMap = parseRelationships(relsXml);
  const sharedStringsXml = zip.file("xl/sharedStrings.xml")?.asText() || null;
  const sharedStrings = sharedStringsXml ? parseSharedStrings(sharedStringsXml) : [];
  const stylesXml = zip.file("xl/styles.xml")?.asText() || null;
  const dateStyleIndices = parseDateStyleIndices(stylesXml);

  const wb: WorkBook = { SheetNames: [], Sheets: {} };
  const sheetTagRegex = /<(?:[A-Za-z0-9_]+:)?sheet\s+([^>]*?)\/?>/g;
  let sheetMatch: RegExpExecArray | null;
  let fallbackIndex = 1;

  while ((sheetMatch = sheetTagRegex.exec(workbookXml)) !== null) {
    const attrs = parseXmlAttributes(sheetMatch[1]);
    const sheetName = attrs.name || `Sayfa${fallbackIndex}`;
    const rId = attrs["r:id"] || attrs.id || "";
    const target = relMap.get(rId) || `worksheets/sheet${fallbackIndex}.xml`;
    const zipPath = resolveWorkbookTarget(target);
    const sheetFile = zip.file(zipPath);

    if (sheetFile && isSafeKey(sheetName)) {
      const ws = parseWorksheetXml(sheetFile.asText(), sharedStrings, dateStyleIndices, opts, date1904);
      wb.SheetNames.push(sheetName);
      wb.Sheets[sheetName] = ws;
    }
    fallbackIndex += 1;
  }

  if (wb.SheetNames.length === 0) {
    throw new Error("Excel dosyasında okunabilir çalışma sayfası bulunamadı.");
  }

  return wb;
}

function updateSheetRef(ws: WorkSheet, r: number, c: number): void {
  if (!ws["!ref"]) {
    ws["!ref"] = encodeRange({ r, c }, { r, c });
    return;
  }
  const current = decodeRange(ws["!ref"]);
  const next: Range = {
    s: { r: Math.min(current.s.r, r), c: Math.min(current.s.c, c) },
    e: { r: Math.max(current.e.r, r), c: Math.max(current.e.c, c) },
  };
  ws["!ref"] = encodeRange(next);
}

function valueToCellObject(value: unknown): CellObject | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "object" && "t" in (value as Record<string, unknown>) && "v" in (value as Record<string, unknown>)) {
    return value as CellObject;
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return { t: "s", v: "" };
    return { t: "d", v: value, w: value.toISOString().slice(0, 10) };
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? { t: "n", v: value } : { t: "s", v: "" };
  }
  if (typeof value === "boolean") {
    return { t: "b", v: value };
  }
  return { t: "s", v: String(value) };
}

function sheetAddAoa(ws: WorkSheet, data: unknown[][], opts?: AOA2SheetOpts): WorkSheet {
  const origin = normalizeOrigin(opts?.origin);
  for (let r = 0; r < data.length; r += 1) {
    const row = data[r];
    if (!Array.isArray(row)) continue;
    for (let c = 0; c < row.length; c += 1) {
      const cell = valueToCellObject(row[c]);
      if (cell) {
        const targetR = origin.r + r;
        const targetC = origin.c + c;
        ws[encodeCell({ r: targetR, c: targetC })] = cell;
        updateSheetRef(ws, targetR, targetC);
      }
    }
  }
  return ws;
}

function aoaToSheet(data: unknown[][], opts?: AOA2SheetOpts): WorkSheet {
  const ws: WorkSheet = {};
  return sheetAddAoa(ws, data, opts);
}

function sheetAddJson<T extends Record<string, unknown>>(
  ws: WorkSheet,
  data: T[],
  opts?: JSON2SheetOpts,
): WorkSheet {
  const origin = normalizeOrigin(opts?.origin);
  const headers: string[] = [];
  const headerSet = new Set<string>();

  if (opts?.header) {
    for (const h of opts.header) {
      if (!headerSet.has(h)) {
        headerSet.add(h);
        headers.push(h);
      }
    }
  }
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    for (const key of Object.keys(item)) {
      if (isSafeKey(key) && !headerSet.has(key)) {
        headerSet.add(key);
        headers.push(key);
      }
    }
  }

  let rowOffset = 0;
  if (!opts?.skipHeader && headers.length > 0) {
    for (let c = 0; c < headers.length; c += 1) {
      ws[encodeCell({ r: origin.r, c: origin.c + c })] = { t: "s", v: headers[c] };
      updateSheetRef(ws, origin.r, origin.c + c);
    }
    rowOffset = 1;
  }

  for (let i = 0; i < data.length; i += 1) {
    const row = data[i];
    if (!row || typeof row !== "object") continue;
    const targetR = origin.r + rowOffset + i;
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      const cell = valueToCellObject((row as Record<string, unknown>)[key]);
      if (cell) {
        ws[encodeCell({ r: targetR, c: origin.c + c })] = cell;
        updateSheetRef(ws, targetR, origin.c + c);
      }
    }
  }

  return ws;
}

function jsonToSheet<T extends Record<string, unknown>>(data: T[], opts?: JSON2SheetOpts): WorkSheet {
  const ws: WorkSheet = {};
  return sheetAddJson(ws, data, opts);
}

function formatCellValue(cell: CellObject | undefined, raw: boolean): unknown {
  if (!cell) return undefined;
  if (raw) return cell.v;
  if (cell.w !== undefined) return cell.w;
  if (cell.v instanceof Date) return cell.v.toISOString().slice(0, 10);
  return cell.v;
}

function sheetToJson<T = Record<string, unknown>>(ws: WorkSheet | undefined, opts?: Sheet2JSONOpts): T[] {
  if (!ws) return [];
  const ref = ws["!ref"];
  if (!ref) return [];

  let range = decodeRange(ref);
  if (typeof opts?.range === "number") {
    range = { s: { r: Math.max(range.s.r, opts.range), c: range.s.c }, e: range.e };
  } else if (typeof opts?.range === "string") {
    range = decodeRange(opts.range);
  } else if (opts?.range && typeof opts.range === "object") {
    range = opts.range;
  }

  const raw = opts?.raw !== false;
  const hasDefval = opts !== undefined && "defval" in opts;

  if (opts?.header === 1) {
    const rows: unknown[][] = [];
    for (let r = range.s.r; r <= range.e.r; r += 1) {
      const rowArr: unknown[] = [];
      let hasValue = false;
      for (let c = range.s.c; c <= range.e.c; c += 1) {
        const cell = ws[encodeCell({ r, c })] as CellObject | undefined;
        const val = formatCellValue(cell, raw);
        if (val !== undefined && val !== "") {
          hasValue = true;
          rowArr.push(val);
        } else if (hasDefval) {
          rowArr.push(opts.defval);
        } else {
          rowArr.push(undefined);
        }
      }
      if (hasValue || opts?.blankrows) {
        rows.push(rowArr);
      }
    }
    return rows as unknown as T[];
  }

  let headers: string[] = [];
  let dataStartRow = range.s.r;

  if (opts?.header === "A") {
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      headers.push(encodeCol(c));
    }
  } else if (Array.isArray(opts?.header)) {
    headers = opts.header;
  } else {
    const seenCounts = new Map<string, number>();
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const cell = ws[encodeCell({ r: range.s.r, c })] as CellObject | undefined;
      const rawHeader = formatCellValue(cell, false);
      let base = rawHeader !== undefined && String(rawHeader).trim() !== "" ? String(rawHeader).trim() : `__EMPTY${c === range.s.c ? "" : `_${c}`}`;
      if (!isSafeKey(base)) base = `col_${c}`;
      const count = seenCounts.get(base) || 0;
      seenCounts.set(base, count + 1);
      headers.push(count === 0 ? base : `${base}_${count}`);
    }
    dataStartRow = range.s.r + 1;
  }

  const result: Record<string, unknown>[] = [];
  for (let r = dataStartRow; r <= range.e.r; r += 1) {
    const rowObj: Record<string, unknown> = {};
    let hasValue = false;

    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const key = headers[c - range.s.c];
      if (!key || !isSafeKey(key)) continue;
      const cell = ws[encodeCell({ r, c })] as CellObject | undefined;
      const val = formatCellValue(cell, raw);
      if (val !== undefined && val !== "") {
        hasValue = true;
        setSafeProperty(rowObj, key, val);
      } else if (hasDefval) {
        setSafeProperty(rowObj, key, opts!.defval);
      }
    }

    if (hasValue || opts?.blankrows) {
      result.push(rowObj);
    }
  }

  return result as unknown as T[];
}

function bookNew(): WorkBook {
  return { SheetNames: [], Sheets: {} };
}

function sanitizeSheetName(name: string, existing: string[]): string {
  let base = String(name || "Sayfa")
    .replace(/[:\\/?*[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31);
  if (!base || !isSafeKey(base)) base = "Sayfa";

  let candidate = base;
  let counter = 2;
  while (existing.includes(candidate)) {
    const suffix = ` (${counter})`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  return candidate;
}

function bookAppendSheet(wb: WorkBook, ws: WorkSheet, name?: string): void {
  const safeName = sanitizeSheetName(name || `Sheet${wb.SheetNames.length + 1}`, wb.SheetNames);
  wb.SheetNames.push(safeName);
  wb.Sheets[safeName] = ws;
}

// ========================
// OOXML STYLES COMPILER
// ========================

function normalizeRgb(rgb?: string): string | null {
  if (!rgb) return null;
  const hex = rgb.replace(/^#/, "").trim().toUpperCase();
  if (/^[0-9A-F]{6}$/.test(hex)) return `FF${hex}`;
  if (/^[0-9A-F]{8}$/.test(hex)) return hex;
  return null;
}

class StyleRegistry {
  private fonts: string[] = [
    '<font><sz val="11"/><name val="Calibri"/></font>',
  ];
  private fontMap = new Map<string, number>([[this.fonts[0], 0]]);

  private fills: string[] = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ];
  private fillMap = new Map<string, number>([
    [this.fills[0], 0],
    [this.fills[1], 1],
  ]);

  private borders: string[] = [
    "<border><left/><right/><top/><bottom/><diagonal/></border>",
  ];
  private borderMap = new Map<string, number>([[this.borders[0], 0]]);

  // Index 0 = default, Index 1 = ISO date format (numFmtId=14)
  private xfs: string[] = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
  ];
  private xfMap = new Map<string, number>([
    [this.xfs[0], 0],
    [this.xfs[1], 1],
  ]);

  register(style?: CellStyle, isDate = false): number {
    if (!style) return isDate ? 1 : 0;

    let fontId = 0;
    if (style.font) {
      const f = style.font;
      const color = normalizeRgb(f.color?.rgb);
      const xml =
        "<font>" +
        (f.bold ? "<b/>" : "") +
        (f.italic ? "<i/>" : "") +
        (f.underline ? "<u/>" : "") +
        `<sz val="${Number.isFinite(f.sz) ? f.sz : 11}"/>` +
        (color ? `<color rgb="${color}"/>` : "") +
        `<name val="${escapeXml(f.name || "Calibri")}"/>` +
        "</font>";
      fontId = this.intern(this.fonts, this.fontMap, xml);
    }

    let fillId = 0;
    if (style.fill?.fgColor?.rgb) {
      const color = normalizeRgb(style.fill.fgColor.rgb);
      if (color) {
        const xml = `<fill><patternFill patternType="solid"><fgColor rgb="${color}"/><bgColor indexed="64"/></patternFill></fill>`;
        fillId = this.intern(this.fills, this.fillMap, xml);
      }
    }

    let borderId = 0;
    if (style.border) {
      const sideXml = (side: "left" | "right" | "top" | "bottom") => {
        const edge = style.border?.[side];
        if (!edge?.style) return `<${side}/>`;
        const color = normalizeRgb(edge.color?.rgb);
        return color
          ? `<${side} style="${escapeXml(edge.style)}"><color rgb="${color}"/></${side}>`
          : `<${side} style="${escapeXml(edge.style)}"/>`;
      };
      const xml = `<border>${sideXml("left")}${sideXml("right")}${sideXml("top")}${sideXml("bottom")}<diagonal/></border>`;
      borderId = this.intern(this.borders, this.borderMap, xml);
    }

    let alignmentXml = "";
    if (style.alignment) {
      const attrs: string[] = [];
      if (style.alignment.horizontal) attrs.push(`horizontal="${escapeXml(style.alignment.horizontal)}"`);
      if (style.alignment.vertical) attrs.push(`vertical="${escapeXml(style.alignment.vertical)}"`);
      if (style.alignment.wrapText) attrs.push('wrapText="1"');
      if (attrs.length > 0) alignmentXml = `<alignment ${attrs.join(" ")}/>`;
    }

    const numFmtId = isDate ? 14 : 0;
    const xfAttrs = [
      `numFmtId="${numFmtId}"`,
      `fontId="${fontId}"`,
      `fillId="${fillId}"`,
      `borderId="${borderId}"`,
      'xfId="0"',
      isDate ? 'applyNumberFormat="1"' : "",
      fontId > 0 ? 'applyFont="1"' : "",
      fillId > 0 ? 'applyFill="1"' : "",
      borderId > 0 ? 'applyBorder="1"' : "",
      alignmentXml ? 'applyAlignment="1"' : "",
    ]
      .filter(Boolean)
      .join(" ");

    const xfXml = alignmentXml ? `<xf ${xfAttrs}>${alignmentXml}</xf>` : `<xf ${xfAttrs}/>`;
    return this.intern(this.xfs, this.xfMap, xfXml);
  }

  private intern(list: string[], map: Map<string, number>, xml: string): number {
    const existing = map.get(xml);
    if (existing !== undefined) return existing;
    const idx = list.length;
    list.push(xml);
    map.set(xml, idx);
    return idx;
  }

  toXml(): string {
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<fonts count="${this.fonts.length}">${this.fonts.join("")}</fonts>` +
      `<fills count="${this.fills.length}">${this.fills.join("")}</fills>` +
      `<borders count="${this.borders.length}">${this.borders.join("")}</borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.xfs.length}">${this.xfs.join("")}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      "</styleSheet>"
    );
  }
}

function serializeWorksheetXml(ws: WorkSheet, styles: StyleRegistry): string {
  const rowMap = new Map<number, Array<{ c: number; address: string; cell: CellObject }>>();
  let minR = Infinity;
  let minC = Infinity;
  let maxR = -1;
  let maxC = -1;

  for (const key of Object.keys(ws)) {
    if (key.startsWith("!")) continue;
    const match = /^([A-Za-z]+)(\d+)$/.exec(key);
    if (!match) continue;
    const cell = ws[key] as CellObject | undefined;
    if (!cell || typeof cell !== "object") continue;

    const addr = decodeCell(key);
    if (addr.r < minR) minR = addr.r;
    if (addr.c < minC) minC = addr.c;
    if (addr.r > maxR) maxR = addr.r;
    if (addr.c > maxC) maxC = addr.c;

    let list = rowMap.get(addr.r);
    if (!list) {
      list = [];
      rowMap.set(addr.r, list);
    }
    list.push({ c: addr.c, address: key.toUpperCase(), cell });
  }

  const ref =
    ws["!ref"] ||
    (maxR >= 0 && maxC >= 0 ? encodeRange({ r: minR, c: minC }, { r: maxR, c: maxC }) : "A1");

  let sheetViewsXml = '<sheetViews><sheetView workbookViewId="0"/>';
  if (ws["!freeze"] && (ws["!freeze"].xSplit || ws["!freeze"].ySplit)) {
    const xSplit = ws["!freeze"].xSplit || 0;
    const ySplit = ws["!freeze"].ySplit || 0;
    const topLeftCell = encodeCell({ r: ySplit, c: xSplit });
    sheetViewsXml =
      '<sheetViews><sheetView workbookViewId="0">' +
      `<pane xSplit="${xSplit}" ySplit="${ySplit}" topLeftCell="${topLeftCell}" activePane="bottomRight" state="frozen"/>` +
      "</sheetView></sheetViews>";
  } else {
    sheetViewsXml = '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  }

  let colsXml = "";
  if (Array.isArray(ws["!cols"]) && ws["!cols"].length > 0) {
    const colParts: string[] = [];
    ws["!cols"].forEach((col, idx) => {
      if (!col) return;
      const width = col.wch ?? col.width ?? (col.wpx ? col.wpx / 7 : undefined);
      if (width !== undefined && Number.isFinite(width)) {
        colParts.push(`<col min="${idx + 1}" max="${idx + 1}" width="${Math.max(4, width + 2).toFixed(2)}" customWidth="1"/>`);
      }
    });
    if (colParts.length > 0) colsXml = `<cols>${colParts.join("")}</cols>`;
  }

  const rowsInfo = ws["!rows"] || [];
  const sortedRows = [...rowMap.keys()].sort((a, b) => a - b);
  const rowXmlParts: string[] = [];

  for (const r of sortedRows) {
    const cells = rowMap.get(r)!;
    cells.sort((a, b) => a.c - b.c);
    const rowInfo = rowsInfo[r];
    const htAttr =
      rowInfo?.hpt && Number.isFinite(rowInfo.hpt)
        ? ` ht="${rowInfo.hpt}" customHeight="1"`
        : rowInfo?.hpx && Number.isFinite(rowInfo.hpx)
          ? ` ht="${(rowInfo.hpx * 0.75).toFixed(2)}" customHeight="1"`
          : "";

    const cellXmlParts: string[] = [];
    for (const { address, cell } of cells) {
      const isDate = cell.t === "d" || cell.v instanceof Date;
      const styleId = styles.register(cell.s, isDate);
      const sAttr = styleId > 0 ? ` s="${styleId}"` : "";

      if (isDate && cell.v instanceof Date && !Number.isNaN(cell.v.getTime())) {
        cellXmlParts.push(`<c r="${address}"${sAttr}><v>${dateToExcelSerial(cell.v)}</v></c>`);
      } else if (cell.t === "n" || (typeof cell.v === "number" && Number.isFinite(cell.v))) {
        cellXmlParts.push(`<c r="${address}"${sAttr}><v>${cell.v}</v></c>`);
      } else if (cell.t === "b" || typeof cell.v === "boolean") {
        cellXmlParts.push(`<c r="${address}" t="b"${sAttr}><v>${cell.v ? 1 : 0}</v></c>`);
      } else {
        const text = cell.v === undefined || cell.v === null ? "" : String(cell.v);
        cellXmlParts.push(
          `<c r="${address}" t="inlineStr"${sAttr}><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`,
        );
      }
    }

    rowXmlParts.push(`<row r="${r + 1}"${htAttr}>${cellXmlParts.join("")}</row>`);
  }

  let autoFilterXml = "";
  if (ws["!autofilter"]?.ref) {
    autoFilterXml = `<autoFilter ref="${escapeXml(ws["!autofilter"].ref)}"/>`;
  }

  let mergeCellsXml = "";
  if (Array.isArray(ws["!merges"]) && ws["!merges"].length > 0) {
    const mergeParts = ws["!merges"].map((m) => `<mergeCell ref="${encodeRange(m)}"/>`);
    mergeCellsXml = `<mergeCells count="${mergeParts.length}">${mergeParts.join("")}</mergeCells>`;
  }

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<dimension ref="${escapeXml(ref)}"/>` +
    sheetViewsXml +
    colsXml +
    `<sheetData>${rowXmlParts.join("")}</sheetData>` +
    autoFilterXml +
    mergeCellsXml +
    "</worksheet>"
  );
}

export function write(wb: WorkBook, opts?: WritingOptions): Uint8Array | string {
  const zip = new PizZip();
  const styles = new StyleRegistry();
  const sheetNames = wb.SheetNames.length > 0 ? wb.SheetNames : ["Sheet1"];

  const contentTypesOverrides: string[] = [
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
  ];
  const workbookSheetsXml: string[] = [];
  const workbookRelsXml: string[] = [
    '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
  ];

  sheetNames.forEach((name, idx) => {
    const sheetNum = idx + 1;
    const ws = wb.Sheets[name] || {};
    const sheetPath = `xl/worksheets/sheet${sheetNum}.xml`;
    zip.file(sheetPath, serializeWorksheetXml(ws, styles));

    contentTypesOverrides.push(
      `<Override PartName="/${sheetPath}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    );
    workbookSheetsXml.push(
      `<sheet name="${escapeXml(name)}" sheetId="${sheetNum}" r:id="rId${sheetNum}"/>`,
    );
    workbookRelsXml.push(
      `<Relationship Id="rId${sheetNum}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheetNum}.xml"/>`,
    );
  });

  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      contentTypesOverrides.join("") +
      "</Types>",
  );

  zip.file(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      "</Relationships>",
  );

  zip.file(
    "xl/workbook.xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets>${workbookSheetsXml.join("")}</sheets>` +
      "</workbook>",
  );

  zip.file(
    "xl/_rels/workbook.xml.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      workbookRelsXml.join("") +
      "</Relationships>",
  );

  zip.file("xl/styles.xml", styles.toXml());

  if (opts?.type === "base64") {
    return zip.generate({ type: "base64", compression: "DEFLATE" });
  }

  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}

export function writeFile(wb: WorkBook, filename: string, opts?: WritingOptions): void {
  const bytes = write(wb, { ...opts, type: "uint8array" }) as Uint8Array;
  const safeFileName = String(filename || "export.xlsx")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .trim() || "export.xlsx";

  if (typeof document !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = safeFileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export const utils = {
  book_new: bookNew,
  book_append_sheet: bookAppendSheet,
  aoa_to_sheet: aoaToSheet,
  sheet_add_aoa: sheetAddAoa,
  json_to_sheet: jsonToSheet,
  sheet_add_json: sheetAddJson,
  sheet_to_json: sheetToJson,
  encode_col: encodeCol,
  decode_col: decodeCol,
  encode_cell: encodeCell,
  decode_cell: decodeCell,
  encode_range: encodeRange,
  decode_range: decodeRange,
};

export default {
  read,
  write,
  writeFile,
  utils,
};
