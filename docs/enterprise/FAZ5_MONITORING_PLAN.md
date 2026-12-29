# FAZ 5.3 — Observability & System Monitoring Plan

- **Tarih:** 2026-12-29
- **Mevcut Araçlar (Ücretsiz/Mevcut Planlar Korunarak):** Lazy-loaded `@sentry/react` (`src/lib/sentry.ts`), `structuredLog` (`src/lib/structuredLog.ts`), `supabaseServiceHealth` (`src/lib/supabaseServiceHealth.ts`), Supabase Dashboard Logs, `cron.job_run_details`, `ai_function_logs`, `ai_quota_reservations`, `certificate_jobs`.

---

## 1. Faz 5.3 Kapsamında Uygulanan Düşük Riskli İyileştirmeler

1. **Sentry KVKK & Secret Sanitizasyonu (`src/lib/sentry.ts`):**
   - `sendDefaultPii: false` açıkça etkinleştirildi.
   - `beforeSend` (`sanitizeSentryEvent`) ve `beforeBreadcrumb` (`sanitizeSentryBreadcrumb`) kancaları eklendi: JWT (`eyJ...`), `Bearer` token, `Authorization`/`Cookie`/`apikey` başlıkları, e-posta adresleri, `tc_no`, `refresh_token`, URL query secret parametreleri (`code`, `token`, `access_token`) ve request body/cookies gönderim öncesi temizlenir.
2. **Sentry Kullanıcı Minimizasyonu (`src/contexts/AuthContext.tsx`):**
   - `Sentry.setUser` artık yalnızca pseudonymized `{ id: nextSession.user.id }` gönderir (`email` kaldırıldı).
3. **Unhandled Promise Rejection İzleme (`src/lib/appRecovery.ts`):**
   - Chunk-load dışı `unhandledrejection` olayları `structuredLog("error", "unhandled_promise_rejection", ...)` + `Sentry.captureException` ile kaydedilir (`AbortError` gürültüsü hariç tutulur).
4. **İstek Korelasyonu (`src/integrations/supabase/client.ts`):**
   - Her Supabase isteği için üretilen `requestId` artık Edge Function 5xx hatalarında hem `structuredLog` hem de Sentry breadcrumb içine (`category: "edge-function"`, `requestId`, `status`, `method`, `functionPath`) yazılır; CORS başlık sözleşmesine dokunulmaz.

---

## 2. İzlenecek Olaylar ve Operasyonel Metrikler

| Olay / Metrik | Kaynak | Önerilen Alarm Eşiği |
|---|---|---|
| Frontend runtime & React Error Boundary | Sentry (`RouteErrorBoundary`, `WidgetErrorBoundary`, `RootCrashBoundary`) | 15 dk içinde > 10 benzersiz kullanıcı veya hata oranı > %1 |
| Unhandled promise rejection | `appRecovery.ts` → Sentry (`tag: source=unhandledrejection`) | Yeni hata imzası veya saatlik > 20 olay |
| Route/chunk yükleme hataları | `appRecovery.ts` (`chunk-error` / `chunk-rejection`) | Deployment sonrası 30 dk içinde spike |
| API timeout & ağ kesintileri | `supabase/client.ts` (`supabaseServiceHealth`) + `invokeEdgeFunction` | Ardışık 2+ 5xx veya P95 > 2.500 ms |
| Auth & token refresh hataları | `sessionRefresh.ts` (`session_refresh_failed`, `session_expired_redirect`) | 15 dk içinde > %5 başarısız yenileme |
| Edge Function hata oranı | Supabase Edge Logs + `client.ts` Sentry breadcrumbs | 5xx oranı > %2 (5 dk pencere) |
| AI kota reserve/commit/refund | `ai_quota_reservations` + `reconcile-stale-ai-quota-reservations` | `reserved` > 15 dk kalan kayıt sayısı > 10 veya refund oranı > %20 |
| `pg_cron` başarısızlıkları | `cron.job_run_details` (`status != 'succeeded'`) | Herhangi bir cron görevinde 2 ardışık hata |
| Sertifika üretim hataları | `certificate_jobs` (`status = 'processing'` > 15 dk veya `failed`) | 30 dk'dan uzun `processing` kayıt (şu an canlıda 5 `processing` kayıt incelenmeli) |
| Storage upload / Abonelik hataları | `storageHelper.ts`, `billing.ts`, `manual_payment_requests` | Herhangi bir 5xx veya yetkisiz erişim (403) artışı |

---

## 3. Olay Müdahale (Incident Response) Kısa Prosedürü

1. **Triage (0–5 dk):** `https://www.isgvizyon.com` erişilebilirliği + Vercel Dashboard + Supabase Health + Sentry son 15 dk hataları + `cron.job_run_details` kontrol edilir.
2. **Sınıflandırma:**
   - **SEV-1 (Kritik):** Login/Auth çöktü, tüm veri erişimi kesildi, veri sızıntısı şüphesi → derhal Vercel rollback veya ilgili Edge Function geri alma / geçici bakım modu.
   - **SEV-2 (Yüksek):** AI veya Sertifika akışı arızalı, ancak çekirdek İSG kayıtları çalışıyor → ilgili Edge Function logları & `ai_quota_reservations` / `certificate_jobs` incelemesi.
   - **SEV-3 (Orta):** Tekil ekran/export hatası → Sentry `requestId` / component stack ile sıcak düzeltme PR'ı.
3. **Kapanış:** Kök neden, etkilenen zaman aralığı ve regresyon testi PR ile kayıt altına alınır.
