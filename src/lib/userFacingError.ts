import { toast } from "sonner";
import { classifyError } from "@/lib/httpErrors";

export type UserFacingErrorDetails = {
  title: string;
  description: string;
  action: string;
  severity: "info" | "warning" | "error";
  code: string;
};

type ToastOptions = {
  title?: string;
  description?: string;
  fallbackTitle?: string;
  fallbackDescription?: string;
  logLabel?: string;
};

const DEFAULT_ERROR: UserFacingErrorDetails = {
  title: "İşlem tamamlanamadı",
  description: "Sistem beklenmeyen bir yanıt verdi veya işlem yarıda kaldı.",
  action: "Birkaç saniye sonra tekrar deneyin. Sorun sürerse sayfayı yenileyin.",
  severity: "error",
  code: "unknown",
};

const TECHNICAL_TEXT_PATTERNS = [
  /^failed\b/i,
  /^fetch\b/i,
  /^error\b/i,
  /^typeerror\b/i,
  /^syntaxerror\b/i,
  /^referenceerror\b/i,
  /^cannot\b/i,
  /^could not\b/i,
  /^null\b/i,
  /^undefined\b/i,
  /^nan\b/i,
  /violates .*constraint/i,
  /duplicate key/i,
  /row-level security/i,
  /jwt/i,
  /supabase/i,
  /postgrest/i,
  /edge function/i,
  /internal server error/i,
  /nace code/i,
];

function getErrorText(error: unknown) {
  if (!error) return "";
  if (typeof error === "string") return error.trim();

  const maybeError = error as {
    message?: unknown;
    error?: unknown;
    error_description?: unknown;
    details?: unknown;
    hint?: unknown;
    code?: unknown;
    status?: unknown;
    statusText?: unknown;
  };

  return String(
    maybeError.message ||
      maybeError.error_description ||
      maybeError.error ||
      maybeError.details ||
      maybeError.hint ||
      maybeError.statusText ||
      maybeError.code ||
      maybeError.status ||
      "",
  ).trim();
}

function normalize(text: string) {
  return text.toLowerCase();
}

function matches(text: string, patterns: string[]) {
  return patterns.some((pattern) => text.includes(pattern));
}

function isTechnicalText(text: string) {
  return TECHNICAL_TEXT_PATTERNS.some((pattern) => pattern.test(text.trim()));
}

function looksEnglishTechnical(text: string) {
  if (!text) return false;
  if (/[çğıöşüÇĞİÖŞÜ]/.test(text)) return false;
  return /^[A-Za-z0-9 ,.'"_\-:;/()]+$/.test(text) && /\b(error|failed|invalid|required|denied|exception)\b/i.test(text);
}

export function getUserFacingError(error: unknown): UserFacingErrorDetails {
  const rawTextEarly = getErrorText(error);
  const textEarly = normalize(rawTextEarly);

  if (matches(textEarly, ["invalid login credentials", "invalid credentials", "invalid grant", "wrong password"])) {
    return {
      title: "Giriş bilgileri doğrulanamadı",
      description: "E-posta veya şifre eşleşmedi.",
      action: "Bilgilerinizi kontrol edin. Şifrenizi unuttuysanız şifre sıfırlama bağlantısını kullanın.",
      severity: "warning",
      code: "invalid_credentials",
    };
  }

  if (matches(textEarly, ["email not confirmed", "e-posta doğrulanmamış", "email confirmation"])) {
    return {
      title: "E-posta doğrulaması gerekli",
      description: "Hesabınız oluşturulmuş olabilir ancak e-posta onayı bekleniyor.",
      action: "Gelen kutunuzu ve spam klasörünü kontrol edin. Gerekirse doğrulama e-postasını yeniden gönderin.",
      severity: "warning",
      code: "email_not_confirmed",
    };
  }

  const classified = classifyError(error);
  if (classified.kind !== "unknown") {
    return {
      title: classified.userTitle,
      description: classified.userDescription,
      action: classified.userAction,
      severity: classified.retryable || classified.kind === "validation" || classified.kind === "unprocessable" ? "warning" : "error",
      code: classified.code,
    };
  }

  const rawText = getErrorText(error);
  const text = normalize(rawText);

  if (!rawText) return DEFAULT_ERROR;

  if (matches(text, ["invalid login credentials", "invalid credentials", "invalid grant", "wrong password"])) {
    return {
      title: "Giriş bilgileri doğrulanamadı",
      description: "E-posta veya şifre eşleşmedi.",
      action: "Bilgilerinizi kontrol edin. Şifrenizi unuttuysanız şifre sıfırlama bağlantısını kullanın.",
      severity: "warning",
      code: "invalid_credentials",
    };
  }

  if (matches(text, ["email not confirmed", "e-posta doğrulanmamış", "email confirmation"])) {
    return {
      title: "E-posta doğrulaması gerekli",
      description: "Hesabınız oluşturulmuş olabilir ancak e-posta onayı bekleniyor.",
      action: "Gelen kutunuzu ve spam klasörünü kontrol edin. Gerekirse doğrulama e-postasını yeniden gönderin.",
      severity: "warning",
      code: "email_not_confirmed",
    };
  }

  if (matches(text, ["row-level security", "violates row-level security policy", "rls"])) {
    return {
      title: "Bu kayıt için erişim izni yok",
      description: "Güvenlik kuralları bu işlemi kabul etmedi.",
      action: "Doğru organizasyon veya firma üzerinde çalıştığınızdan emin olun.",
      severity: "warning",
      code: "rls_policy",
    };
  }

  if (matches(text, ["payload too large", "file too large", "dosya boyutu", "too large", "izin verilen sınırı"])) {
    return {
      title: "Dosya çok büyük",
      description: "Seçilen dosya izin verilen boyut sınırını aşıyor.",
      action: "Dosyayı küçültüp tekrar yükleyin veya daha küçük parçalar halinde deneyin.",
      severity: "warning",
      code: "file_too_large",
    };
  }

  if (matches(text, ["bu dosya türü yüklenemez", "invalid file type", "mime"])) {
    return {
      title: "Dosya türü desteklenmiyor",
      description: "Seçilen dosyanın uzantısı veya türü bu yükleme için uygun değil.",
      action: "İzin verilen bir dosya seçip tekrar deneyin.",
      severity: "warning",
      code: "invalid_file_type",
    };
  }

  if (matches(text, ["storage", "upload", "bucket", "dosya", "file", "object"])) {
    return {
      title: "Dosya işlemi tamamlanamadı",
      description: "Dosya yükleme, indirme veya depolama işlemi sırasında sorun oluştu.",
      action: "Dosya formatını, boyutunu ve bağlantınızı kontrol edip tekrar deneyin.",
      severity: "warning",
      code: "storage",
    };
  }

  if (matches(text, ["json", "syntaxerror", "expected ','", "unexpected token", "parse"])) {
    return {
      title: "Gelen veri okunamadı",
      description: "Sistemden dönen yanıt beklenen formatta değil.",
      action: "İşlemi tekrar deneyin. Sorun sürerse destek ekibine bildirin.",
      severity: "error",
      code: "parse",
    };
  }

  if (matches(text, ["insertbefore", "removechild", "replacechild", "appendchild", "notfounderror"])) {
    return {
      title: "Sayfa görünümü yenilenemedi",
      description: "Tarayıcı eklentisi, otomatik çeviri veya sayfa içi bir müdahale arayüzü etkiledi.",
      action: "Sayfayı yenileyin. Devam ederse otomatik çeviri ve tarayıcı eklentilerini kapatıp tekrar deneyin.",
      severity: "warning",
      code: "dom_mutation",
    };
  }

  if (matches(text, ["failed to fetch dynamically imported module", "chunkloaderror", "loading chunk"])) {
    return {
      title: "Uygulama güncellemesi gerekli",
      description: "Yeni bir sürüm yayınlandıktan sonra eski sayfa dosyaları yüklenemedi.",
      action: "Sayfayı yenileyerek güncel sürüme geçin.",
      severity: "warning",
      code: "chunk_load",
    };
  }

  if (isTechnicalText(rawText) || looksEnglishTechnical(rawText)) return DEFAULT_ERROR;

  return {
    title: "İşlem tamamlanamadı",
    description: rawText,
    action: "Bilgileri kontrol edip tekrar deneyin.",
    severity: "error",
    code: "message",
  };
}

export function getUserFacingErrorDescription(error: unknown) {
  const details = getUserFacingError(error);
  return `${details.description} ${details.action}`.trim();
}

export function getUserFacingErrorMessage(error: unknown) {
  return getUserFacingError(error).title;
}

export function notifyUserFacingError(error: unknown, options: ToastOptions = {}) {
  if (options.logLabel) {
    console.error(options.logLabel, error);
  }

  const details = getUserFacingError(error);
  const title =
    options.title ||
    (details.code === "unknown" ? options.fallbackTitle : undefined) ||
    details.title;
  const description =
    options.description ||
    (details.code === "unknown" ? options.fallbackDescription : undefined) ||
    getUserFacingErrorDescription(error);

  if (details.severity === "warning") {
    toast.warning(title, { description });
    return;
  }

  if (details.severity === "info") {
    toast.info(title, { description });
    return;
  }

  toast.error(title, { description });
}
