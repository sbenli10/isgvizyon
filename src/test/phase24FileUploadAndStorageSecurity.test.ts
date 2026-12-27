import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  type AllowedUploadExtension,
  detectFileSignature,
  sanitizeUploadBaseName,
  validateUploadMetadata,
  validateUploadedFileBytes,
} from "../../supabase/functions/_shared/file_upload_guard";
import { assertSafeClientUpload } from "@/lib/storageHelper";
import {
  buildStorageObjectRef,
  clampSignedUrlExpiresIn,
  isSafeStorageObjectPath,
  parseStorageObjectRef,
} from "@/lib/storageObject";

const repoRoot = path.resolve(__dirname, "../..");

const readRepoFile = (relativePath: string) =>
  fs.readFileSync(path.join(repoRoot, relativePath), "utf8");

const PORTAL_EXTENSIONS: readonly AllowedUploadExtension[] = [
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "docx",
  "xlsx",
];

/**
 * Builds a minimal syntactically valid ZIP archive (Local File Headers + Central Directory + EOCD)
 * so OOXML (.docx/.xlsx), ZIP-bomb, path-traversal, and macro checks can be tested against real bytes.
 */
function buildSyntheticZip(
  entries: Array<{
    name: string;
    compressedSize?: number;
    uncompressedSize?: number;
    payload?: Uint8Array;
  }>,
  options?: { overrideTotalEntries?: number },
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
  const totalCount = options?.overrideTotalEntries ?? entries.length;
  eocdView.setUint16(8, totalCount, true);
  eocdView.setUint16(10, totalCount, true);
  eocdView.setUint32(12, cdSize, true);
  eocdView.setUint32(16, cdOffset, true);

  const totalLength = cdOffset + cdSize + eocd.byteLength;
  const out = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of [...localParts, ...cdParts, eocd]) {
    out.set(part, cursor);
    cursor += part.byteLength;
  }
  return out;
}

const VALID_PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]);
const VALID_PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const VALID_JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const VALID_WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const VALID_DOCX_BYTES = buildSyntheticZip([
  { name: "[Content_Types].xml" },
  { name: "word/document.xml" },
]);
const VALID_XLSX_BYTES = buildSyntheticZip([
  { name: "[Content_Types].xml" },
  { name: "xl/workbook.xml" },
]);

describe("Faz 2.4 — File Upload Magic-Byte, MIME, Extension & Archive Guard", () => {
  it("accepts valid PDF, PNG, JPEG, WebP, DOCX, and XLSX uploads", () => {
    const cases = [
      { fileName: "risk-analizi.pdf", mimeType: "application/pdf", bytes: VALID_PDF_BYTES, expectedExt: "pdf" },
      { fileName: "saha-foto.png", mimeType: "image/png", bytes: VALID_PNG_BYTES, expectedExt: "png" },
      { fileName: "ekipman.jpeg", mimeType: "image/jpeg", bytes: VALID_JPEG_BYTES, expectedExt: "jpg" },
      { fileName: "kroki.webp", mimeType: "image/webp", bytes: VALID_WEBP_BYTES, expectedExt: "webp" },
      {
        fileName: "prosedur.docx",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        bytes: VALID_DOCX_BYTES,
        expectedExt: "docx",
      },
      {
        fileName: "ekipman-listesi.xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        bytes: VALID_XLSX_BYTES,
        expectedExt: "xlsx",
      },
    ];

    for (const testCase of cases) {
      const result = validateUploadedFileBytes({
        fileName: testCase.fileName,
        declaredMimeType: testCase.mimeType,
        fileSize: testCase.bytes.byteLength,
        bytes: testCase.bytes,
        maxBytes: 10 * 1024 * 1024,
        allowedExtensions: PORTAL_EXTENSIONS,
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.extension).toBe(testCase.expectedExt);
      }
    }
  });

  it("rejects spoofed MIME types when magic bytes do not match declared MIME", () => {
    const htmlBytes = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const htmlAsPdf = validateUploadedFileBytes({
      fileName: "belge.pdf",
      declaredMimeType: "application/pdf",
      fileSize: htmlBytes.byteLength,
      bytes: htmlBytes,
      maxBytes: 10 * 1024 * 1024,
      allowedExtensions: PORTAL_EXTENSIONS,
    });
    expect(htmlAsPdf.ok).toBe(false);
    if (!htmlAsPdf.ok) {
      expect(htmlAsPdf.status).toBe(415);
    }

    const pngAsPdfMime = validateUploadedFileBytes({
      fileName: "belge.png",
      declaredMimeType: "application/pdf",
      fileSize: VALID_PNG_BYTES.byteLength,
      bytes: VALID_PNG_BYTES,
      maxBytes: 10 * 1024 * 1024,
      allowedExtensions: PORTAL_EXTENSIONS,
    });
    expect(pngAsPdfMime.ok).toBe(false);
    if (!pngAsPdfMime.ok) {
      expect(pngAsPdfMime.code).toBe("mime_signature_mismatch");
    }
  });

  it("rejects mismatched extensions, dangerous extensions, and double extensions", () => {
    const pngNamedPdf = validateUploadedFileBytes({
      fileName: "rapor.pdf",
      declaredMimeType: "application/pdf",
      fileSize: VALID_PNG_BYTES.byteLength,
      bytes: VALID_PNG_BYTES,
      maxBytes: 10 * 1024 * 1024,
      allowedExtensions: PORTAL_EXTENSIONS,
    });
    expect(pngNamedPdf.ok).toBe(false);
    if (!pngNamedPdf.ok) {
      expect(pngNamedPdf.code).toBe("extension_signature_mismatch");
    }

    const svgMeta = validateUploadMetadata({
      fileName: "logo.svg",
      declaredMimeType: "image/svg+xml",
      fileSize: 512,
      maxBytes: 10 * 1024 * 1024,
      allowedExtensions: PORTAL_EXTENSIONS,
    });
    expect(svgMeta.ok).toBe(false);
    if (!svgMeta.ok) {
      expect(svgMeta.code).toBe("unsafe_file_extension");
    }

    const doubleExt = validateUploadMetadata({
      fileName: "fatura.html.pdf",
      declaredMimeType: "application/pdf",
      fileSize: 512,
      maxBytes: 10 * 1024 * 1024,
      allowedExtensions: PORTAL_EXTENSIONS,
    });
    expect(doubleExt.ok).toBe(false);
    if (!doubleExt.ok) {
      expect(doubleExt.code).toBe("unsafe_file_extension");
    }
  });

  it("enforces file size limits, non-empty checks, and declared vs actual byte length", () => {
    const emptyFile = validateUploadMetadata({
      fileName: "bos.pdf",
      declaredMimeType: "application/pdf",
      fileSize: 0,
      maxBytes: 10 * 1024 * 1024,
      allowedExtensions: PORTAL_EXTENSIONS,
    });
    expect(emptyFile.ok).toBe(false);
    if (!emptyFile.ok) {
      expect(emptyFile.code).toBe("file_empty");
    }

    const tooLarge = validateUploadMetadata({
      fileName: "dev.pdf",
      declaredMimeType: "application/pdf",
      fileSize: 10 * 1024 * 1024 + 1,
      maxBytes: 10 * 1024 * 1024,
      allowedExtensions: PORTAL_EXTENSIONS,
    });
    expect(tooLarge.ok).toBe(false);
    if (!tooLarge.ok) {
      expect(tooLarge.status).toBe(413);
      expect(tooLarge.code).toBe("file_too_large");
    }

    const sizeMismatch = validateUploadedFileBytes({
      fileName: "rapor.pdf",
      declaredMimeType: "application/pdf",
      fileSize: 999,
      bytes: VALID_PDF_BYTES,
      maxBytes: 10 * 1024 * 1024,
      allowedExtensions: PORTAL_EXTENSIONS,
    });
    expect(sizeMismatch.ok).toBe(false);
    if (!sizeMismatch.ok) {
      expect(sizeMismatch.code).toBe("file_size_mismatch");
    }
  });

  it("blocks path traversal and unsafe filenames on both server and client guards", () => {
    for (const unsafeName of ["../secret.pdf", "..\\secret.pdf", "dir/file.pdf", "a\u0000b.pdf"]) {
      const meta = validateUploadMetadata({
        fileName: unsafeName,
        declaredMimeType: "application/pdf",
        fileSize: 128,
        maxBytes: 10 * 1024 * 1024,
        allowedExtensions: PORTAL_EXTENSIONS,
      });
      expect(meta.ok).toBe(false);
    }

    expect(sanitizeUploadBaseName("İş Sağlığı Raporu (2026)!!.pdf")).toBe("is-sagligi-raporu-2026");

    const dummyPdf = new File([VALID_PDF_BYTES], "test.pdf", { type: "application/pdf" });
    expect(() => assertSafeClientUpload("../other-org/file.pdf", dummyPdf)).toThrow();
    expect(() => assertSafeClientUpload("firma-arsivi\\bad\\file.pdf", dummyPdf)).toThrow();
    expect(() => assertSafeClientUpload("/leading-slash.pdf", dummyPdf)).toThrow();

    const dummySvg = new File(["<svg/>"], "xss.svg", { type: "image/svg+xml" });
    expect(() => assertSafeClientUpload("library/org/123/xss.svg", dummySvg)).toThrow();

    const oversized = new File([new Uint8Array(10)], "big.pdf", { type: "application/pdf" });
    expect(() => assertSafeClientUpload("library/org/123/big.pdf", oversized, 5)).toThrow();
  });

  it("blocks ZIP bombs, entry-count floods, ZIP path traversal, Office macros, and plain ZIP archives", () => {
    const zipBomb = buildSyntheticZip([
      { name: "[Content_Types].xml", compressedSize: 10, uncompressedSize: 10 },
      { name: "word/document.xml", compressedSize: 100, uncompressedSize: 60 * 1024 * 1024 },
    ]);
    expect(detectFileSignature(zipBomb)).toMatchObject({ ok: false, code: "unsafe_archive" });

    const highRatioBomb = buildSyntheticZip([
      { name: "[Content_Types].xml", compressedSize: 10, uncompressedSize: 10 },
      { name: "word/document.xml", compressedSize: 100, uncompressedSize: 5 * 1024 * 1024 },
    ]);
    expect(detectFileSignature(highRatioBomb)).toMatchObject({ ok: false, code: "unsafe_archive" });

    const tooManyEntries = buildSyntheticZip(
      [{ name: "[Content_Types].xml" }, { name: "word/document.xml" }],
      { overrideTotalEntries: 600 },
    );
    expect(detectFileSignature(tooManyEntries)).toMatchObject({ ok: false, code: "unsafe_archive" });

    const traversalZip = buildSyntheticZip([
      { name: "[Content_Types].xml" },
      { name: "../evil.txt" },
      { name: "word/document.xml" },
    ]);
    expect(detectFileSignature(traversalZip)).toMatchObject({ ok: false, code: "unsafe_archive" });

    const macroDocx = buildSyntheticZip([
      { name: "[Content_Types].xml" },
      { name: "word/document.xml" },
      { name: "word/vbaProject.bin" },
    ]);
    const macroResult = validateUploadedFileBytes({
      fileName: "makrolu.docx",
      declaredMimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      fileSize: macroDocx.byteLength,
      bytes: macroDocx,
      maxBytes: 10 * 1024 * 1024,
      allowedExtensions: PORTAL_EXTENSIONS,
    });
    expect(macroResult.ok).toBe(false);
    if (!macroResult.ok) {
      expect(macroResult.code).toBe("macro_not_allowed");
    }

    const plainZip = buildSyntheticZip([{ name: "readme.txt" }]);
    expect(detectFileSignature(plainZip)).toMatchObject({ ok: false, code: "unsupported_file_type" });
  });
});

describe("Faz 2.4 — Storage RLS, Tenant Isolation, Signed URL & Parser Hardening Contracts", () => {
  it("hardens safety_documents storage policies for firma-arsivi and library without weakening Faz 2.1", () => {
    const sql = readRepoFile("supabase/migrations/20261227005000_harden_safety_documents_storage_rls.sql");

    expect(sql).toContain("public = false");
    expect(sql).toContain("20971520");
    expect(sql).toContain("10485760");
    expect(sql).toContain("public.can_access_company_archive_object");
    expect(sql).toContain("public.can_access_safety_library_object");
    expect(sql).toContain("public.is_safe_storage_object_path");
    expect(sql).toMatch(/revoke all on function public\.can_access_company_archive_object\(text, text\) from public, anon;/i);
    expect(sql).toMatch(/revoke all on function public\.can_access_safety_library_object\(text, text\) from public, anon;/i);

    // Must NOT weaken or drop Faz 2.1 osgb-archive policies or delete existing user objects
    expect(sql).not.toMatch(/DROP\s+POLICY.*osgb_archive/i);
    expect(sql).not.toMatch(/DELETE\s+FROM\s+storage\.objects/i);
  });

  it("enforces path safety and short-lived Signed URL TTL clamping in storageObject & send-report-email", () => {
    expect(isSafeStorageObjectPath("firma-arsivi/123/belgeler/rapor.pdf")).toBe(true);
    expect(isSafeStorageObjectPath("../etc/passwd")).toBe(false);
    expect(isSafeStorageObjectPath("a//b.pdf")).toBe(false);
    expect(isSafeStorageObjectPath("a\\b.pdf")).toBe(false);
    expect(isSafeStorageObjectPath("/leading.pdf")).toBe(false);

    expect(clampSignedUrlExpiresIn(undefined)).toBe(900);
    expect(clampSignedUrlExpiresIn(10)).toBe(60);
    expect(clampSignedUrlExpiresIn(60 * 60 * 24 * 7)).toBe(3600);

    const validRef = buildStorageObjectRef("safety_documents", "library/org/org-1/doc.pdf");
    expect(parseStorageObjectRef(validRef)).toEqual({
      bucket: "safety_documents",
      path: "library/org/org-1/doc.pdf",
    });
    expect(parseStorageObjectRef("storage://safety_documents/../../secret.pdf")).toBeNull();

    const sendReportSrc = readRepoFile("supabase/functions/send-report-email/index.ts");
    expect(sendReportSrc).toContain("MAX_REPORT_SIGNED_URL_SECONDS = 60 * 60 * 48");
    expect(sendReportSrc).toContain("isSafeStoragePath");
    expect(sendReportSrc).toContain("ownedByUser");
    expect(sendReportSrc).toContain("ownedByOrg");
  });

  it("scopes SafetyLibrary and companyArchive to tenant paths and eliminates getPublicUrl on private bucket", () => {
    const safetyLibrarySrc = readRepoFile("src/pages/SafetyLibrary.tsx");
    expect(safetyLibrarySrc).toContain("library/org/${profile.organization_id}");
    expect(safetyLibrarySrc).toContain("library/user/${user.id}");
    expect(safetyLibrarySrc).toContain("createSignedUrl(file.path, 60 * 15)");
    expect(safetyLibrarySrc).not.toContain("getPublicUrl");

    const companyArchiveSrc = readRepoFile("src/lib/companyArchive.ts");
    expect(companyArchiveSrc).toContain("MAX_ARCHIVE_UPLOAD_BYTES");
    expect(companyArchiveSrc).toContain("MAX_ARCHIVE_ZIP_TOTAL_BYTES");
    expect(companyArchiveSrc).toContain("assertSafeCompanyArchiveId");
    expect(companyArchiveSrc).toContain("isSafeHttpsOrHttpUrl");

    const storageHelperSrc = readRepoFile("src/lib/storageHelper.ts");
    expect(storageHelperSrc).toContain("PRIVATE_STORAGE_BUCKETS");
    expect(storageHelperSrc).toContain("assertSafeClientUpload");
  });

  it("hardens osgb-client-portal-upload, upload-equipment-excel, DocumentAnalysis, and fileOptimizer", () => {
    const portalUploadSrc = readRepoFile("supabase/functions/osgb-client-portal-upload/index.ts");
    expect(portalUploadSrc).toContain("validateUploadMetadata");
    expect(portalUploadSrc).toContain("validateUploadedFileBytes");
    expect(portalUploadSrc).toContain("contentType: verified.canonicalMimeType");
    // Pre-validates metadata BEFORE reading file.arrayBuffer() into memory
    expect(portalUploadSrc.indexOf("validateUploadMetadata")).toBeLessThan(
      portalUploadSrc.indexOf("file.arrayBuffer()"),
    );

    const equipmentExcelSrc = readRepoFile("supabase/functions/upload-equipment-excel/index.ts");
    expect(equipmentExcelSrc).toContain("MAX_EQUIPMENT_ROWS = 500");
    expect(equipmentExcelSrc).toContain("maxBodyBytes: 1024 * 1024");
    expect(equipmentExcelSrc).toContain("/^[=+\\-@]/");
    expect(equipmentExcelSrc).not.toContain("error instanceof Error ? error.message");

    const docAnalysisSrc = readRepoFile("src/pages/DocumentAnalysis.tsx");
    expect(docAnalysisSrc).toContain("MAX_DOCUMENT_BYTES");
    expect(docAnalysisSrc).toContain("MAX_PDF_TEXT_PAGES");
    expect(docAnalysisSrc).toContain("inspectDocxArchiveSafety");
    expect(docAnalysisSrc).toContain("isPdfMagicBytes");
    expect(docAnalysisSrc).toContain("SafeDocumentError");

    const optimizerSrc = readRepoFile("src/lib/fileOptimizer.ts");
    expect(optimizerSrc).toContain("SAFE_COMPRESSIBLE_IMAGE_MIME_TYPES");
    expect(optimizerSrc).not.toContain("image/svg");
  });
});
