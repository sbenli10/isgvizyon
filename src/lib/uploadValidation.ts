const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const BLOCKED_EXTENSIONS = new Set(["exe", "bat", "cmd", "com", "msi", "scr", "js", "mjs", "html", "htm", "sh"]);

export function getFileExtension(fileName: string) {
  const parts = fileName.toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() || "" : "";
}

export function assertUploadableFile(file: File) {
  if (!file || file.size <= 0) {
    throw Object.assign(new Error("Dosya boş veya okunamadı."), { code: "empty_file" });
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw Object.assign(new Error("Dosya boyutu izin verilen sınırı aşıyor."), {
      status: 413,
      code: "file_too_large",
    });
  }

  const extension = getFileExtension(file.name);
  if (BLOCKED_EXTENSIONS.has(extension)) {
    throw Object.assign(new Error("Bu dosya türü yüklenemez."), {
      status: 415,
      code: "invalid_file_type",
    });
  }
}
