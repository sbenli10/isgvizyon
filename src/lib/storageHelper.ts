import { supabase } from "@/integrations/supabase/client";
import { hasControlCharacters } from "@/lib/formatters";
import { optimizeImage } from "./fileOptimizer";
import { assertUploadableFile } from "./uploadValidation";

const MAX_CLIENT_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

const PRIVATE_STORAGE_BUCKETS = new Set([
  "certificate-files",
  "dof-images",
  "safety_documents",
  "osgb-client-portal",
  "manual-payment-receipts",
]);

const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  "exe",
  "dll",
  "bat",
  "cmd",
  "sh",
  "ps1",
  "js",
  "mjs",
  "html",
  "htm",
  "svg",
  "php",
  "vbs",
  "scr",
  "jar",
  "msi",
]);

export function assertSafeClientUpload(filePath: string, file: File, maxBytes = MAX_CLIENT_UPLOAD_BYTES) {
  const trimmedPath = String(filePath ?? "").trim();
  if (
    !trimmedPath ||
    trimmedPath.startsWith("/") ||
    trimmedPath.endsWith("/") ||
    trimmedPath.includes("//") ||
    trimmedPath.includes("\\") ||
    /(^|\/)\.\.(\/|$)/.test(trimmedPath) ||
    hasControlCharacters(trimmedPath)
  ) {
    throw new Error("Güvensiz dosya yolu reddedildi.");
  }

  if (file.size <= 0 || file.size > maxBytes) {
    throw new Error("Dosya boyutu izin verilen sınırı aşıyor veya dosya boş.");
  }

  const parts = file.name.toLowerCase().split(".").filter(Boolean);
  const ext = parts.length > 1 ? parts[parts.length - 1] : "";
  if (BLOCKED_UPLOAD_EXTENSIONS.has(ext) || parts.slice(1, -1).some((seg) => BLOCKED_UPLOAD_EXTENSIONS.has(seg))) {
    throw new Error("Güvenlik nedeniyle bu dosya türü yüklenemez.");
  }
}

/**
 * Supabase Storage'a dosya yükleyen merkezi fonksiyon.
 * Resimleri otomatik sıkıştırır, PDF vb. dosyaları olduğu gibi yükler.
 */
export const uploadFileOptimized = async (
  bucket: string,
  filePath: string,
  rawFile: File,
): Promise<string> => {
  assertUploadableFile(rawFile);
  assertSafeClientUpload(filePath, rawFile);
  const fileToUpload = await optimizeImage(rawFile);

  const { error } = await supabase.storage
    .from(bucket)
    .upload(filePath, fileToUpload, { upsert: true });

  if (error) {
    console.error("Supabase yükleme hatası:", error);
    throw new Error("Dosya yüklenemedi. Lütfen dosya türünü ve yetkilerinizi kontrol edin.");
  }

  // Private bucket'larda public URL dönmek yanlış olur.
  // Bu durumda storage path'i döndürüp signed URL üretimini ayrı akışa bırakıyoruz.
  if (PRIVATE_STORAGE_BUCKETS.has(bucket)) {
    return filePath;
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return data.publicUrl;
};
