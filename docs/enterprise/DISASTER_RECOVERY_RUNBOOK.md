# FAZ 5.4 — Reliability & Disaster Recovery Runbook

- **Tarih:** 2026-12-29
- **Durum Notu:** Yedekleme ve izole geri yükleme testi kullanıcı tarafından ertelenmiştir. Aşağıdaki RTO/RPO değerleri **hedeflenen** hedeflerdir; izole geri yükleme tatbikatı yapılmadan "doğrulanmış SLA" olarak kabul edilmemelidir.

---

## 1. Hata Koşulu Dayanıklılık Matrisi (Mevcut Sistem Doğrulaması)

| Hata Koşulu | Mevcut Uygulama Davranışı | Koruma Mekanizması |
|---|---|---|
| **Supabase erişilemez (5xx)** | 2 ardışık 5xx veya ilk 503'te `supabaseServiceHealth` olayı yayınlanır; kullanıcıya Türkçe kurtarma mesajı gösterilir | `client.ts` + `supabaseServiceHealth.ts` + `userFacingError.ts` |
| **İnternet bağlantısı kesilir** | `isOfflineError` / `network` sınıflandırması; idempotent `GET` çağrıları sınırlı backoff ile 2 kez denenir, mutasyonlar tekrarlanmaz | `httpErrors.ts` + `safeRetry.ts` |
| **Google OAuth başarısız** | `AuthCallback` güvenli hata ekranı gösterir, hassas token bırakmadan `/auth` ekranına yönlendirir | `AuthCallback.tsx` + PKCE |
| **Token refresh başarısız** | Eşzamanlı 401'ler tek `singleFlightRefresh` içinde birleştirilir; başarısızlıkta intended route kaydedilip `/auth?reason=session_expired` açılır | `sessionRefresh.ts` + `client.ts` |
| **AI sağlayıcısı yanıt vermez** | 90 sn istemci timeout; Edge Function başarısız/timeout durumda `refund_ai_quota` yapar; yarım kalanlar 10 dk cron ile iade edilir | `invokeEdgeFunction.ts` + `feature_limits.ts` + `pg_cron` #8 |
| **Storage upload yarıda kalır** | İstemci ön doğrulaması + hata yakalama; başarısız yüklemede DB referansı yazılmaz | `storageHelper.ts` + `uploadValidation.ts` |
| **Edge Function timeout** | `client.ts` 90 sn, `invokeEdgeFunction.ts` 90 sn, `certificateApi.ts` 30 sn timeout; non-JSON 502/504 yanıtında `safeJsonParse` | `client.ts`, `invokeEdgeFunction.ts`, `certificateApi.ts` |
| **Sertifika oluşturma başarısız** | POST mutasyonları otomatik tekrar edilmez (duplicate job önlenir); `certificates-generate` `retryFailedOnly: true` destekler | `certificateApi.ts` + `certificates-worker` |
| **Cron görevi hata verir** | `cron.job_run_details` üzerinde kaydedilir; sonraki periyotta idempotent olarak yeniden çalışır | `pg_cron` (6 aktif görev) |
| **Kullanıcı işlemi yarıda kapatır** | Form taslakları `usePersistentDraft` / `usePersistentFormDraft` ile korunur; `AbortSignal` iptalleri hata olarak raporlanmaz | `usePersistentDraft.ts` + `isAbortError` |

---

## 2. Hedeflenen RTO / RPO (Doğrulanmamış Hedefler)

| Senaryo | Hedef RTO | Hedef RPO | Mevcut Doğrulama Durumu |
|---|---|---|---|
| Frontend hatalı sürüm (Vercel) | **< 5 dk** | **0** (stateless) | Vercel Instant Rollback hazır |
| Edge Function hatalı sürüm | **< 15 dk** | **0** | Git commit'ten `supabase functions deploy` ile geri dönüş |
| PostgreSQL veri kaybı / bozulma | **< 2 saat** (hedef) | **≤ 24 saat** (günlük yedek) / **≤ 5 dk** (PITR etkinleştirilirse) | **DOĞRULANMADI** — tam yedek ve izole restore tatbikatı bekleniyor |
| Storage nesne kaybı | **< 4 saat** (hedef) | **≤ 24 saat** (harici senkron kurulduğunda) | **DOĞRULANMADI** — Supabase DB yedeği Storage nesnelerini kapsamaz; ayrı S3/R2 senkron gerekir |

---

## 3. Felaket Kurtarma Prosedürleri (Runbook)

### 3.1 PostgreSQL ve Storage Yedekleme Stratejisi (Plan)
- **PostgreSQL:** Supabase Pro günlük otomatik yedekler (7 gün) + haftalık şifreli mantıksal yedek (`pg_dump --format=custom --no-owner` → SHA-256 checksum → ayrı coğrafi/bulut depolama). Ticari müşteri > 50 olduğunda PITR değerlendirilmeli.
- **Storage:** `safety_documents`, `certificate-files`, `reports`, `dof-reports`, `osgb-client-portal`, `manual-payment-receipts` bucket'ları için harici S3/Cloudflare R2 artımlı senkronizasyon + nesne sayısı/byte toplamı bütünlük kontrolü.
- **Bütünlük Tatbikatı:** Çeyreklik olarak izole boş PostgreSQL veritabanına geri yükleme (`pg_restore`), satır/tablo sayısı ve RLS politikası doğrulaması.

### 3.2 Vercel Rollback
1. Vercel Dashboard → `isgvizyon` → **Deployments** → son bilinen sağlam Production deployment seçilir → **Promote to Production** (Instant Rollback).
2. Git tarafında `git revert <commit>` ile yeni PR açılıp `main` senkronize edilir (asla `force push` yapılmaz).

### 3.3 Edge Function Rollback
1. Son sağlam Git commit'ine geçilir (`git checkout <good-sha> -- supabase/functions/<fn>`).
2. `supabase functions deploy <fn> --project-ref elmdzekyyoepdrpnfppn` çalıştırılır (`verify_jwt` ayarı `supabase/config.toml` ile korunur).
3. Anonim erişim reddi smoke testi (`curl.exe`) ile güvenlik doğrulanır.

### 3.4 Secret Sızıntısı / Hesap Erişimi / Güvenlik Olayı
1. **Secret Rotasyonu:** İlgili anahtar (`GEMINI_API_KEY`, `CERTIFICATE_WORKER_SECRET`, `NOTIFICATION_CRON_SECRET`, `OSGB_BATCH_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`) hemen yenilenir; eski anahtar iptal edilir ve caller sistemler (cron/worker) güncellenir.
2. **Hesap Erişimi Kaybı:** GitHub, Supabase, Vercel ve DNS/Domain hesaplarında en az 2 yetkili sahip + donanım/TOTP 2FA + çevrimdışı kasa kurtarma kodları zorunlu tutulmalıdır.
3. **Production Güvenlik Olayı:** Etkilenen oturumlar iptal edilir, `audit_logs` / `platform_admin_audit_logs` / Supabase Auth logs korunur; KVKK ihlal bildirimi (72 saat kuralı) için hukuk danışmanı devreye alınır.
