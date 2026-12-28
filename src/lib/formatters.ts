import { withTemporaryBodyChild } from "@/lib/safeDom";

export interface SanitizeFileNameOptions {
  separator?: "-" | "_";
  fallback?: string;
}

/**
 * Checks whether a string contains ASCII control characters (0x00-0x1F or 0x7F).
 * Avoids regex control-character patterns while remaining strict for path/file validation.
 */
export function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Removes XML 1.0 illegal control characters (0x00-0x08, 0x0B, 0x0C, 0x0E-0x1F).
 */
export function stripXmlControlCharacters(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    const isIllegal =
      (code >= 0x00 && code <= 0x08) ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f);
    if (!isIllegal) {
      out += value[i];
    }
  }
  return out;
}

/**
 * Produces a cross-platform safe filename while preserving Turkish characters.
 */
export function sanitizeFileName(
  value?: string | null,
  options: SanitizeFileNameOptions = {},
): string {
  const separator = options.separator ?? "-";
  const fallback = options.fallback ?? "belge";

  const raw = String(value ?? "");
  let withoutControl = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    withoutControl += code <= 0x1f || code === 0x7f ? " " : raw[i];
  }

  const collapsed = withoutControl
    .replace(/[<>:"/\\|?*]+/g, separator)
    .trim()
    .replace(/\s+/g, separator)
    .replace(separator === "_" ? /_+/g : /-+/g, separator)
    .replace(separator === "_" ? /^_+|_+$/g : /^-+|-+$/g, "");

  return collapsed || fallback;
}

export function formatDateTr(
  value?: string | Date | null,
  fallback = "-",
): string {
  if (!value) return fallback;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toLocaleDateString("tr-TR");
}

export function formatDateTimeTr(
  value?: string | Date | null,
  fallback = "-",
): string {
  if (!value) return fallback;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime())
    ? fallback
    : parsed.toLocaleString("tr-TR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

export function formatCurrencyTr(
  amount?: number | null,
  currency = "TRY",
): string {
  const numeric = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency: currency || "TRY",
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch {
    return `${numeric.toLocaleString("tr-TR")} ${currency || "TRY"}`;
  }
}

export function formatNumberTr(value?: number | null): string {
  const numeric = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return numeric.toLocaleString("tr-TR");
}

export function formatFileSizeTr(bytes?: number | null): string {
  const safe = typeof bytes === "number" && Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
}

export function getErrorMessage(error: unknown, fallback = "Beklenmeyen bir hata oluştu."): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }
  if (error && typeof error === "object" && "message" in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) {
      return msg.trim();
    }
  }
  return fallback;
}

export function triggerBlobDownload(
  blob: Blob,
  filename: string,
  revokeDelayMs = 0,
): void {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return;
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;

  withTemporaryBodyChild(anchor, () => {
    anchor.click();
  });

  if (revokeDelayMs > 0) {
    setTimeout(() => URL.revokeObjectURL(url), revokeDelayMs);
  } else {
    URL.revokeObjectURL(url);
  }
}
