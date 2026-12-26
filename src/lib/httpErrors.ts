export type AppErrorKind =
  | "validation"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "timeout"
  | "conflict"
  | "unprocessable"
  | "rate_limit"
  | "server_error"
  | "bad_gateway"
  | "unavailable"
  | "gateway_timeout"
  | "offline"
  | "network"
  | "aborted"
  | "session"
  | "unknown";

export type ClassifiedError = {
  kind: AppErrorKind;
  status: number | null;
  retryable: boolean;
  userTitle: string;
  userDescription: string;
  userAction: string;
  code: string;
};

const STATUS_MAP: Record<number, Omit<ClassifiedError, "status" | "retryable">> = {
  400: {
    kind: "validation",
    userTitle: "Bilgileri kontrol edin",
    userDescription: "Gönderilen bilgiler beklenen formatta değil.",
    userAction: "Eksik veya hatalı alanları düzeltip tekrar deneyin.",
    code: "validation",
  },
  401: {
    kind: "unauthorized",
    userTitle: "Oturum doğrulanamadı",
    userDescription: "Oturum süreniz dolmuş olabilir veya güvenli erişim anahtarı yenilenemedi.",
    userAction: "Yeniden giriş yapın. Çalışmanız mümkün olduğunca korunur.",
    code: "unauthorized",
  },
  403: {
    kind: "forbidden",
    userTitle: "Bu işlem için yetkiniz yok",
    userDescription: "Hesabınız bu işlemi yapmaya yetkili değil veya gerekli erişim tanımlanmamış.",
    userAction: "Rol ve yetki ayarlarınızı kontrol edin. Gerekirse organizasyon yöneticisinden erişim isteyin.",
    code: "permission",
  },
  404: {
    kind: "not_found",
    userTitle: "İlgili kayıt bulunamadı",
    userDescription: "İşlem yapılmak istenen veri silinmiş, taşınmış veya erişilemez durumda olabilir.",
    userAction: "Listeyi yenileyin ve doğru kayıt üzerinde işlem yaptığınızdan emin olun.",
    code: "not_found",
  },
  408: {
    kind: "timeout",
    userTitle: "İşlem zaman aşımına uğradı",
    userDescription: "Sunucu beklenen sürede yanıt vermedi.",
    userAction: "Biraz sonra tekrar deneyin. Büyük dosya veya yoğun işlem varsa daha küçük parçalar halinde deneyin.",
    code: "timeout",
  },
  409: {
    kind: "conflict",
    userTitle: "Aynı kayıt zaten mevcut",
    userDescription: "Aynı bilgilerle daha önce oluşturulmuş bir kayıt bulundu.",
    userAction: "Mevcut kaydı kontrol edin; gerekiyorsa yeni kayıt yerine güncelleme yapın.",
    code: "duplicate",
  },
  422: {
    kind: "unprocessable",
    userTitle: "İşlem tamamlanamadı",
    userDescription: "Gönderilen bilgiler iş kuralına uymuyor veya işlem şu an uygulanamıyor.",
    userAction: "Girdiğiniz bilgileri kontrol edip tekrar deneyin.",
    code: "unprocessable",
  },
  429: {
    kind: "rate_limit",
    userTitle: "Çok fazla deneme yapıldı",
    userDescription: "Sistem güvenliği için kısa süreli istek sınırına ulaşıldı.",
    userAction: "30-60 saniye bekleyin ve tekrar deneyin.",
    code: "rate_limit",
  },
  500: {
    kind: "server_error",
    userTitle: "İşlem şu anda tamamlanamadı",
    userDescription: "Sunucu bu isteği işlerken beklenmeyen bir sorun oluştu.",
    userAction: "Birkaç dakika sonra yeniden deneyin. Sorun devam ederse destek ekibine bildirin.",
    code: "server_error",
  },
  502: {
    kind: "bad_gateway",
    userTitle: "Ara servise ulaşılamadı",
    userDescription: "Uygulama ile veri servisi arasındaki bağlantı geçici olarak koptu.",
    userAction: "Birkaç dakika sonra yeniden deneyin.",
    code: "bad_gateway",
  },
  503: {
    kind: "unavailable",
    userTitle: "Servis geçici olarak kullanılamıyor",
    userDescription: "Kayıtlar veya rapor ekranları kısa süreliğine yanıt veremiyor.",
    userAction: "Birkaç dakika sonra yeniden deneyin. Sorun devam ederse destek ekibine bildirin.",
    code: "unavailable",
  },
  504: {
    kind: "gateway_timeout",
    userTitle: "Sunucu yanıtı gecikti",
    userDescription: "İstek zaman aşımına uğradı ve tamamlanamadı.",
    userAction: "Bağlantınızı kontrol edip biraz sonra tekrar deneyin.",
    code: "gateway_timeout",
  },
};

const RETRYABLE_STATUSES = new Set([408, 429, 502, 503, 504]);

function readStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as { status?: unknown; statusCode?: unknown; code?: unknown };
  const status = Number(candidate.status ?? candidate.statusCode);
  if (Number.isFinite(status) && status >= 400) return status;
  const codeStatus = Number(candidate.code);
  return Number.isFinite(codeStatus) && codeStatus >= 400 ? codeStatus : null;
}

function readText(error: unknown) {
  if (!error) return "";
  if (typeof error === "string") return error;
  const candidate = error as { message?: unknown; error?: unknown; name?: unknown };
  return String(candidate.message || candidate.error || candidate.name || "").trim();
}

export function isAbortError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { name?: string; message?: string };
  const text = `${candidate.name || ""} ${candidate.message || ""}`.toLowerCase();
  return candidate.name === "AbortError" || text.includes("aborted") || text.includes("abortError".toLowerCase());
}

export function isOfflineError(error: unknown) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const text = readText(error).toLowerCase();
  return text.includes("offline") || text.includes("internet disconnected");
}

export function classifyError(error: unknown): ClassifiedError {
  if (isAbortError(error)) {
    return {
      kind: "aborted",
      status: null,
      retryable: false,
      userTitle: "İşlem iptal edildi",
      userDescription: "İstek tamamlanmadan durduruldu.",
      userAction: "Gerekirse işlemi yeniden başlatın.",
      code: "aborted",
    };
  }

  if (isOfflineError(error)) {
    return {
      kind: "offline",
      status: null,
      retryable: true,
      userTitle: "İnternet bağlantısı yok",
      userDescription: "Cihaz çevrimdışı görünüyor. Kayıtlar şu anda güncellenemiyor.",
      userAction: "Bağlantınızı kontrol edin ve yeniden deneyin.",
      code: "offline",
    };
  }

  const duplicateCode = error && typeof error === "object" ? String((error as { code?: unknown }).code || "") : "";
  const duplicateText = readText(error).toLowerCase();
  if (duplicateCode === "23505" || duplicateText.includes("duplicate key") || duplicateText.includes("unique constraint")) {
    return {
      ...STATUS_MAP[409],
      status: 409,
      retryable: false,
    };
  }

  const status = readStatus(error);
  if (status && STATUS_MAP[status]) {
    return {
      ...STATUS_MAP[status],
      status,
      retryable: RETRYABLE_STATUSES.has(status),
    };
  }

  const text = readText(error).toLowerCase();
  if (text.includes("timeout") || text.includes("timed out") || text.includes("deadline")) {
    return { ...STATUS_MAP[408], status: 408, retryable: true };
  }
  if (
    text.includes("failed to fetch") ||
    text.includes("networkerror") ||
    text.includes("network request failed") ||
    text.includes("load failed")
  ) {
    return {
      kind: "network",
      status: null,
      retryable: true,
      userTitle: "Bağlantı sorunu oluştu",
      userDescription: "Sunucuya erişim sırasında ağ bağlantısı kesildi veya yanıt alınamadı.",
      userAction: "İnternet bağlantınızı kontrol edin. VPN kullanıyorsanız kapatıp tekrar deneyin.",
      code: "network",
    };
  }
  if (text.includes("jwt") || text.includes("refresh token") || text.includes("session")) {
    return {
      kind: "session",
      status: 401,
      retryable: false,
      userTitle: "Oturum doğrulanamadı",
      userDescription: "Oturum süreniz dolmuş olabilir veya güvenli erişim anahtarı yenilenemedi.",
      userAction: "Yeniden giriş yapın. Çalışmanız mümkün olduğunca korunur.",
      code: "session",
    };
  }

  return {
    kind: "unknown",
    status,
    retryable: false,
    userTitle: "İşlem tamamlanamadı",
    userDescription: "Sistem beklenmeyen bir yanıt verdi veya işlem yarıda kaldı.",
    userAction: "Birkaç saniye sonra tekrar deneyin. Sorun sürerse sayfayı yenileyin.",
    code: "unknown",
  };
}

export function isRetryableStatus(status?: number | null) {
  return typeof status === "number" && RETRYABLE_STATUSES.has(status);
}
