export type AllowedUploadExtension = "pdf" | "jpg" | "jpeg" | "png" | "webp" | "docx" | "xlsx";

export type FileValidationSuccess = {
  ok: true;
  extension: "pdf" | "jpg" | "png" | "webp" | "docx" | "xlsx";
  canonicalMimeType: string;
  safeBaseName: string;
};

export type FileValidationFailure = {
  ok: false;
  status: 400 | 413 | 415;
  code:
    | "invalid_file_name"
    | "unsafe_file_extension"
    | "file_empty"
    | "file_too_large"
    | "file_size_mismatch"
    | "unsupported_file_type"
    | "mime_signature_mismatch"
    | "extension_signature_mismatch"
    | "unsafe_archive"
    | "macro_not_allowed";
  message: string;
};

export type FileValidationResult = FileValidationSuccess | FileValidationFailure;

const DANGEROUS_EXTENSIONS = new Set([
  "exe",
  "dll",
  "bat",
  "cmd",
  "sh",
  "bash",
  "ps1",
  "psm1",
  "js",
  "mjs",
  "cjs",
  "ts",
  "html",
  "htm",
  "xhtml",
  "svg",
  "svgz",
  "xml",
  "php",
  "phtml",
  "jsp",
  "asp",
  "aspx",
  "vbs",
  "vbe",
  "scr",
  "jar",
  "war",
  "com",
  "msi",
  "hta",
  "docm",
  "xlsm",
  "pptm",
]);

const EXTENSION_TO_CANONICAL: Record<
  AllowedUploadExtension,
  { ext: FileValidationSuccess["extension"]; mime: string }
> = {
  pdf: { ext: "pdf", mime: "application/pdf" },
  jpg: { ext: "jpg", mime: "image/jpeg" },
  jpeg: { ext: "jpg", mime: "image/jpeg" },
  png: { ext: "png", mime: "image/png" },
  webp: { ext: "webp", mime: "image/webp" },
  docx: {
    ext: "docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  xlsx: {
    ext: "xlsx",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
};

const MAX_ZIP_ENTRIES = 500;
const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_ZIP_COMPRESSION_RATIO = 100;
const RATIO_CHECK_MIN_UNCOMPRESSED = 1024 * 1024; // 1 MB

export function sanitizeUploadBaseName(fileName: string): string {
  const withoutExtension = fileName.replace(/\.[^.]+$/, "");
  const transliterated = withoutExtension
    .replace(/[İIı]/g, "i")
    .replace(/[Şş]/g, "s")
    .replace(/[Ğğ]/g, "g")
    .replace(/[Çç]/g, "c")
    .replace(/[Öö]/g, "o")
    .replace(/[Üü]/g, "u");
  const cleaned = transliterated
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/\.+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 80);

  return cleaned || "dosya";
}

function normalizeDeclaredMime(rawMime?: string | null): string {
  const base = String(rawMime ?? "").split(";", 1)[0].trim().toLowerCase();
  if (base === "image/jpg") return "image/jpeg";
  return base;
}

export function validateUploadMetadata(input: {
  fileName: string;
  declaredMimeType?: string | null;
  fileSize: number;
  maxBytes: number;
  allowedExtensions: readonly AllowedUploadExtension[];
}):
  | {
      ok: true;
      expectedExtension: FileValidationSuccess["extension"];
      expectedMimeType: string;
      safeBaseName: string;
    }
  | FileValidationFailure {
  const rawName = String(input.fileName ?? "").trim();

  if (
    !rawName ||
    rawName.length > 255 ||
    rawName.includes("/") ||
    rawName.includes("\\") ||
    rawName.includes("..") ||
    /[\x00-\x1f\x7f]/.test(rawName)
  ) {
    return {
      ok: false,
      status: 400,
      code: "invalid_file_name",
      message: "Dosya adı geçersiz veya güvenli olmayan karakterler içeriyor.",
    };
  }

  const dotParts = rawName.toLowerCase().split(".").filter(Boolean);
  if (dotParts.length < 2) {
    return {
      ok: false,
      status: 415,
      code: "unsupported_file_type",
      message: "Dosya uzantısı eksik veya desteklenmiyor.",
    };
  }

  const ext = dotParts[dotParts.length - 1];
  const innerExtensions = dotParts.slice(1, -1);
  if (DANGEROUS_EXTENSIONS.has(ext) || innerExtensions.some((part) => DANGEROUS_EXTENSIONS.has(part))) {
    return {
      ok: false,
      status: 415,
      code: "unsafe_file_extension",
      message: "Güvenlik nedeniyle bu dosya uzantısına izin verilmiyor.",
    };
  }

  const allowedSet = new Set<string>(input.allowedExtensions);
  if (!allowedSet.has(ext)) {
    return {
      ok: false,
      status: 415,
      code: "unsupported_file_type",
      message: "Desteklenmeyen dosya türü.",
    };
  }

  if (!Number.isFinite(input.fileSize) || input.fileSize <= 0) {
    return {
      ok: false,
      status: 400,
      code: "file_empty",
      message: "Boş dosya yüklenemez.",
    };
  }

  if (input.fileSize > input.maxBytes) {
    return {
      ok: false,
      status: 413,
      code: "file_too_large",
      message: "Dosya boyutu izin verilen sınırı aşıyor.",
    };
  }

  const canonical = EXTENSION_TO_CANONICAL[ext as AllowedUploadExtension];
  const declaredMime = normalizeDeclaredMime(input.declaredMimeType);
  if (declaredMime && declaredMime !== "application/octet-stream" && declaredMime !== canonical.mime) {
    return {
      ok: false,
      status: 415,
      code: "mime_signature_mismatch",
      message: "Dosya MIME türü ile dosya uzantısı uyuşmuyor.",
    };
  }

  return {
    ok: true,
    expectedExtension: canonical.ext,
    expectedMimeType: canonical.mime,
    safeBaseName: sanitizeUploadBaseName(rawName),
  };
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

function inspectOfficeOpenXmlArchive(
  bytes: Uint8Array,
):
  | { ok: true; mimeType: string }
  | FileValidationFailure {
  const decoder = new TextDecoder("utf-8", { fatal: false });
  const entryNames: string[] = [];
  let totalCompressed = 0;
  let totalUncompressed = 0;

  // End of Central Directory (EOCD) imzasını sondan ara (PK\x05\x06)
  let eocdOffset = -1;
  const searchStart = Math.max(0, bytes.byteLength - 65557);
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

  if (eocdOffset !== -1) {
    const totalEntries = readUint16LE(bytes, eocdOffset + 10);
    const cdSize = readUint32LE(bytes, eocdOffset + 12);
    const cdOffset = readUint32LE(bytes, eocdOffset + 16);

    if (totalEntries === 0 || totalEntries > MAX_ZIP_ENTRIES) {
      return {
        ok: false,
        status: 415,
        code: "unsafe_archive",
        message: "Arşiv dosya girdi sayısı güvenlik sınırlarını aşıyor.",
      };
    }

    if (cdOffset + cdSize > bytes.byteLength) {
      return {
        ok: false,
        status: 415,
        code: "unsafe_archive",
        message: "Bozuk veya geçersiz Office arşiv yapısı.",
      };
    }

    let cursor = cdOffset;
    for (let i = 0; i < totalEntries; i += 1) {
      if (cursor + 46 > bytes.byteLength) {
        return {
          ok: false,
          status: 415,
          code: "unsafe_archive",
          message: "Bozuk Office arşiv dizini.",
        };
      }
      if (
        bytes[cursor] !== 0x50 ||
        bytes[cursor + 1] !== 0x4b ||
        bytes[cursor + 2] !== 0x01 ||
        bytes[cursor + 3] !== 0x02
      ) {
        return {
          ok: false,
          status: 415,
          code: "unsafe_archive",
          message: "Geçersiz Office arşiv girdisi.",
        };
      }

      const compressedSize = readUint32LE(bytes, cursor + 20);
      const uncompressedSize = readUint32LE(bytes, cursor + 24);
      const nameLen = readUint16LE(bytes, cursor + 28);
      const extraLen = readUint16LE(bytes, cursor + 30);
      const commentLen = readUint16LE(bytes, cursor + 32);

      if (cursor + 46 + nameLen > bytes.byteLength) {
        return {
          ok: false,
          status: 415,
          code: "unsafe_archive",
          message: "Bozuk Office arşiv dosya adı.",
        };
      }

      const entryName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
      if (entryName.startsWith("/") || entryName.includes("\\") || /(^|\/)\.\.(\/|$)/.test(entryName)) {
        return {
          ok: false,
          status: 415,
          code: "unsafe_archive",
          message: "Arşiv içinde güvenli olmayan dosya yolu tespit edildi.",
        };
      }

      entryNames.push(entryName);
      totalCompressed += compressedSize;
      totalUncompressed += uncompressedSize;

      if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
        return {
          ok: false,
          status: 415,
          code: "unsafe_archive",
          message: "Sıkıştırılmış dosya açılmış boyut sınırını aşıyor.",
        };
      }

      cursor += 46 + nameLen + extraLen + commentLen;
    }
  } else {
    // EOCD bulunamıyorsa Local File Header taramasıyla en azından temel yapıyı doğrula
    let cursor = 0;
    while (cursor + 30 <= bytes.byteLength && entryNames.length <= MAX_ZIP_ENTRIES) {
      if (
        bytes[cursor] !== 0x50 ||
        bytes[cursor + 1] !== 0x4b ||
        bytes[cursor + 2] !== 0x03 ||
        bytes[cursor + 3] !== 0x04
      ) {
        break;
      }
      const compressedSize = readUint32LE(bytes, cursor + 18);
      const uncompressedSize = readUint32LE(bytes, cursor + 22);
      const nameLen = readUint16LE(bytes, cursor + 26);
      const extraLen = readUint16LE(bytes, cursor + 28);
      if (cursor + 30 + nameLen > bytes.byteLength) {
        return {
          ok: false,
          status: 415,
          code: "unsafe_archive",
          message: "Bozuk Office arşiv başlığı.",
        };
      }
      const entryName = decoder.decode(bytes.subarray(cursor + 30, cursor + 30 + nameLen));
      if (entryName.startsWith("/") || entryName.includes("\\") || /(^|\/)\.\.(\/|$)/.test(entryName)) {
        return {
          ok: false,
          status: 415,
          code: "unsafe_archive",
          message: "Arşiv içinde güvenli olmayan dosya yolu tespit edildi.",
        };
      }
      entryNames.push(entryName);
      totalCompressed += compressedSize;
      totalUncompressed += uncompressedSize;
      if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES || entryNames.length > MAX_ZIP_ENTRIES) {
        return {
          ok: false,
          status: 415,
          code: "unsafe_archive",
          message: "Sıkıştırılmış dosya güvenlik sınırlarını aşıyor.",
        };
      }
      const step = 30 + nameLen + extraLen + compressedSize;
      if (step <= 30) break;
      cursor += step;
    }
  }

  if (
    totalUncompressed >= RATIO_CHECK_MIN_UNCOMPRESSED &&
    totalCompressed > 0 &&
    totalUncompressed / totalCompressed > MAX_ZIP_COMPRESSION_RATIO
  ) {
    return {
      ok: false,
      status: 415,
      code: "unsafe_archive",
      message: "Olağandışı sıkıştırma oranına sahip dosya güvenlik nedeniyle reddedildi.",
    };
  }

  const lowerNames = entryNames.map((n) => n.toLowerCase());
  if (lowerNames.some((n) => n.endsWith("vbaproject.bin") || n.includes("/activex/"))) {
    return {
      ok: false,
      status: 415,
      code: "macro_not_allowed",
      message: "Makro içeren Office belgelerine izin verilmiyor.",
    };
  }

  const hasContentTypes = lowerNames.includes("[content_types].xml");
  if (!hasContentTypes) {
    return {
      ok: false,
      status: 415,
      code: "unsupported_file_type",
      message: "Geçerli bir Office belgesi yapısı doğrulanamadı.",
    };
  }

  if (lowerNames.some((n) => n.startsWith("word/"))) {
    return {
      ok: true,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
  }

  if (lowerNames.some((n) => n.startsWith("xl/"))) {
    return {
      ok: true,
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }

  return {
    ok: false,
    status: 415,
    code: "unsupported_file_type",
    message: "Sıradan ZIP arşivleri veya desteklenmeyen belge türleri kabul edilmiyor.",
  };
}

export function detectFileSignature(
  bytes: Uint8Array,
): { ok: true; mimeType: string } | FileValidationFailure {
  if (bytes.byteLength < 8) {
    return {
      ok: false,
      status: 415,
      code: "unsupported_file_type",
      message: "Dosya içeriği tanınamadı.",
    };
  }

  // PDF: %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return { ok: true, mimeType: "application/pdf" };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ok: true, mimeType: "image/jpeg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ok: true, mimeType: "image/png" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ok: true, mimeType: "image/webp" };
  }

  // ZIP / OOXML (DOCX / XLSX): PK\x03\x04
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return inspectOfficeOpenXmlArchive(bytes);
  }

  return {
    ok: false,
    status: 415,
    code: "unsupported_file_type",
    message: "Dosya içeriği desteklenen bir imza ile eşleşmiyor.",
  };
}

export function validateUploadedFileBytes(input: {
  fileName: string;
  declaredMimeType?: string | null;
  fileSize: number;
  bytes: Uint8Array;
  maxBytes: number;
  allowedExtensions: readonly AllowedUploadExtension[];
}): FileValidationResult {
  const metaCheck = validateUploadMetadata({
    fileName: input.fileName,
    declaredMimeType: input.declaredMimeType,
    fileSize: input.fileSize,
    maxBytes: input.maxBytes,
    allowedExtensions: input.allowedExtensions,
  });

  if (metaCheck.ok === false && "code" in metaCheck) return metaCheck;
  if (!("expectedMimeType" in metaCheck)) {
    return {
      ok: false,
      status: 400,
      code: "invalid_file_name",
      message: "Dosya üst verisi doğrulanamadı.",
    };
  }

  if (input.bytes.byteLength !== input.fileSize || input.bytes.byteLength > input.maxBytes) {
    return {
      ok: false,
      status: 400,
      code: "file_size_mismatch",
      message: "Dosya boyutu doğrulaması başarısız oldu.",
    };
  }

  const signature = detectFileSignature(input.bytes);
  if (signature.ok === false && "code" in signature) return signature;
  if (!("mimeType" in signature)) {
    return {
      ok: false,
      status: 415,
      code: "unsupported_file_type",
      message: "Dosya imzası doğrulanamadı.",
    };
  }

  if (signature.mimeType !== metaCheck.expectedMimeType) {
    return {
      ok: false,
      status: 415,
      code: "extension_signature_mismatch",
      message: "Dosya içeriği ile dosya uzantısı uyuşmuyor.",
    };
  }

  const declaredMime = normalizeDeclaredMime(input.declaredMimeType);
  if (declaredMime && declaredMime !== "application/octet-stream" && declaredMime !== signature.mimeType) {
    return {
      ok: false,
      status: 415,
      code: "mime_signature_mismatch",
      message: "Dosya içeriği ile bildirilen MIME türü uyuşmuyor.",
    };
  }

  return {
    ok: true,
    extension: metaCheck.expectedExtension,
    canonicalMimeType: signature.mimeType,
    safeBaseName: metaCheck.safeBaseName,
  };
}
