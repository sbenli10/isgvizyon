# İSG Vizyon — Web & Mobil Ortak Backend Sözleşmesi (`MOBILE_BACKEND_CONTRACT`)

- **Tarih:** 2026-12-28
- **Sürüm:** 1.0 (Faz 4.7 — Mevcut Canlı Backend Sözleşmesi)
- **Supabase Proje ID:** `elmdzekyyoepdrpnfppn`
- **Base URL:** `https://elmdzekyyoepdrpnfppn.supabase.co`
  - PostgREST: `/rest/v1/*`
  - Auth: `/auth/v1/*`
  - Storage: `/storage/v1/*`
  - Edge Functions: `/functions/v1/<function-name>`
  - Realtime: `wss://elmdzekyyoepdrpnfppn.supabase.co/realtime/v1/websocket`

> **Kapsam Notu:** Bu doküman mevcut canlı backend'in Web ve Android/iOS istemciler tarafından ortak kullanım sözleşmesini tanımlar. Mobil uygulama koduna (`mobile/`), canlı Auth redirect URL'lerine, CORS veya RLS yapılandırmasına bu fazda değişiklik yapılmamıştır.

---

## 1. Supabase Auth Sözleşmesi

| Alan | Sözleşme |
|---|---|
| Sağlayıcı | Supabase Auth (Email/Şifre + Google OAuth PKCE) |
| Gerekli Başlıklar | `apikey: <SUPABASE_ANON_KEY>`, `Authorization: Bearer <access_token>` |
| Oturum Yenileme | Single-flight `refreshSession()` — eş zamanlı 401 yanıtlarında tek refresh isteği yapılmalı; refresh başarısızsa istemci güvenli oturum temizliği yapıp login ekranına yönlendirmelidir. |
| Token Saklama (Mobil) | Mobil istemci `AsyncStorage` yerine platform güvenli deposu (**iOS Keychain / Android EncryptedSharedPreferences / Expo SecureStore**) kullanmalıdır. `service_role` anahtarı hiçbir istemciye gömülemez. |
| Oturum Kapatma Temizliği | `signOut()` sonrası tüm istemci önbellekleri (React Query, bildirim store, taslaklar, yerel SQLite/offline cache) temizlenmelidir. |

---

## 2. Organizasyon, Workspace ve Roller

- **Kiracı İzolasyonu (Multi-Tenancy):** Her kullanıcı `profiles.organization_id` üzerinden bir organizasyona bağlıdır. Tüm tablo ve Storage erişimleri PostgreSQL RLS politikaları ile sunucu tarafında zorunlu kılınır; istemci yalnızca `organization_id` göndererek başka organizasyona erişemez.
- **Hassas Profil Koruması (`protect_profile_sensitive_fields`):** Normal kullanıcılar `profiles` üzerinde `is_platform_admin`, `role`, `subscription_plan`, `subscription_status`, `is_active`, `organization_id` alanlarını doğrudan güncelleyemez (trigger + RLS ile engellenir).
- **Roller:** `admin`, `specialist` / `isg_expert`, `doctor`, `viewer`, `client` (organizasyon içi roller) + `is_platform_admin = true` (platform yöneticisi; ek oturum guard doğrulaması gerekir).
- **OSGB Yetkileri:** OSGB tablolarına ve işlemlerine erişim, veritabanı seviyesinde aktif OSGB aboneliği veya geçerli OSGB demo hakkı + organizasyon üyeliği ile korunur.

---

## 3. Abonelik ve Atomik AI Kota Sözleşmesi

- **Paketler:** `free`, `premium`, `osgb` (ve aktif demo planları). Paket durumunu okumak için `get_my_billing_overview` RPC'si kullanılır (tek kaynak).
- **Atomik AI Kota Akışı (Faz 2.2/2.3):**
  1. İstemci her mantıksal AI isteği için benzersiz bir `x-idempotency-key` üretir (`^[A-Za-z0-9:._-]{8,128}$`, örn. `ai_<action>_<uuid>`).
  2. Ağ hatası / 502 / 503 / 504 nedeniyle yeniden deneme yapılırsa **aynı `x-idempotency-key`** gönderilir. Yeni kullanıcı işlemi her zaman yeni anahtar üretir.
  3. Edge Function veritabanında `reserve_ai_quota` ile kotayı atomik rezerve eder; AI sağlayıcısı başarılıysa `commit_ai_quota`, başarısız/timeout ise `refund_ai_quota` çağırır.
  4. Yarım kalan `reserved` kayıtlar `reconcile-stale-ai-quota-reservations` (`pg_cron`, her 10 dk, 900s lease, batch 100) ile otomatik uzlaştırılır.
- **İstemci Kota Sayacı Yasak:** İstemciler `feature_usage` tablosunu doğrudan güncelleyemez (RLS korumalı).

---

## 4. Edge Function Endpoint Envanteri (34 Canlı Fonksiyon)

### 4.1 JWT Korumalı AI Fonksiyonları (13 Adet — `verify_jwt = true`, `POST`)

Tamamı `Authorization: Bearer <jwt>` + `x-idempotency-key` destekler, atomik AI kota rezervasyon/commit/refund uygular:

| Fonksiyon | Amaç | Girdi Özeti (JSON) | Çıktı Özeti (JSON) |
|---|---|---|---|
| `analyze-blueprint` | Kroki / yerleşim planı AI analizi | `{ imageBase64 \| imageUrl, companyContext? }` | `{ success, analysis, hazards, ... }` |
| `analyze-document-obligations` | Mevzuat / doküman yükümlülük analizi | `{ text, documentType?, companyId? }` | `{ success, obligations, summary }` |
| `analyze-hazard` | Tekil tehlike/risk analizi | `{ description, sector?, context? }` | `{ success, hazard, riskScore, actions }` |
| `analyze-image` | Saha fotoğrafı İSG tehlike analizi | `{ imageBase64, mimeType, prompt? }` | `{ success, findings, riskLevel }` |
| `bulk-capa-analyze` | Toplu DÖF fotoğraf/bulgu analizi | `{ items[], companyId?, context? }` | `{ success, results[] }` |
| `evacuation-ai` | Tahliye planı AI yerleşim/öneri | `{ floorPlan, buildingInfo }` | `{ success, plan, recommendations }` |
| `extract-pdf-ocr` | PDF/görsel OCR metin çıkarımı | `{ fileBase64, mimeType, fileName? }` | `{ success, text, pages? }` |
| `generate-adep-analysis` | ADEP acil durum planı analizi | `{ companyId, companyInfo, hazardClass }` | `{ success, adepData }` |
| `generate-agenda` | İSG kurul toplantı gündemi üretimi | `{ companyId, previousItems?, period }` | `{ success, agenda[] }` |
| `nace-risk-analyze` | NACE koduna göre risk matrisi | `{ naceCode, sector?, employeeCount? }` | `{ success, risks[] }` |
| `risk-library-generate` | Sektörel risk kütüphanesi üretimi | `{ sector, topic, count? }` | `{ success, items[] }` |
| `training-questions-generate` | İSG eğitim sınav soruları üretimi | `{ topic, difficulty?, count? }` | `{ success, questions[] }` |
| `work-instruction-generate` | İş güvenliği talimatı üretimi | `{ title, sector, equipment? }` | `{ success, instruction }` |

### 4.2 Diğer JWT Korumalı Fonksiyonlar (14 Adet — `verify_jwt = true`)

| Fonksiyon | HTTP | Amaç | Mobil Uygunluğu |
|---|---|---|---|
| `billing-checkout` | `POST` | Web ödeme oturumu | Mobil mağaza politikalarına (IAP / harici web) göre yönlendirilir |
| `billing-portal` | `POST` | Abonelik yönetim portalı | WebView / harici tarayıcı |
| `billing-start-trial` | `POST` | Demo/deneme başlatma | Doğrudan kullanılabilir |
| `compliance-check` | `POST` | Uyumluluk değerlendirmesi | Doğrudan kullanılabilir |
| `isgkatip-sync` | `POST` | İSG-KATİP senkronizasyon (SSRF korumalı) | Doğrudan kullanılabilir |
| `myk-sync` | `POST` | MYK belge sorgulama/senkron | Doğrudan kullanılabilir |
| `nace-query` | `POST` | NACE kod sorgulama | Doğrudan kullanılabilir |
| `send-report-email` | `POST` | E-posta rapor gönderimi | Doğrudan kullanılabilir |
| `upload-equipment-excel` | `POST` | Ekipman Excel yükleme/işleme | Doğrudan kullanılabilir |
| `certificates-create` | `POST` | Sertifika kaydı + iş oluşturma | Doğrudan kullanılabilir (retry YAPILMAZ) |
| `certificates-generate` | `POST` | Sertifika üretim işini tetikleme | Doğrudan kullanılabilir (retry YAPILMAZ) |
| `certificates-status` | `GET` | `?certificateId=<uuid>` iş durumu | Idempotent GET, güvenli retry |
| `certificates-download` | `GET` | `?certificateId=<uuid>` toplu indirme URL | Idempotent GET, signed URL |
| `certificates-download-item` | `GET` | `?itemId=<uuid>` tekil PDF signed URL | Idempotent GET, signed URL |

### 4.3 Özel Yetkilendirmeli Fonksiyonlar (7 Adet — `verify_jwt = false`)

| Fonksiyon | HTTP | Yetkilendirme Mekanizması | Mobil Kullanım |
|---|---|---|---|
| `certificates-verify` | `GET` | Herkese açık doğrulama (`?code=<verify_code>` + `apikey`) | **QR tarayıcı ekranında doğrudan kullanılır** |
| `osgb-client-portal-upload` | `POST` | Portal token (`token_hash` doğrulama + magic-byte dosya guard) | Müşteri portalı akışı (web/mobil) |
| `billing-webhook` | `POST` | Stripe HMAC imza (`stripe-signature`) | Yalnızca sunucu-sunucu |
| `certificates-worker` | `POST` | `CERTIFICATE_WORKER_SECRET` | Yalnızca iç worker |
| `generate-notifications` | `POST` | `NOTIFICATION_CRON_SECRET` | Yalnızca cron/backend |
| `osgb-automation-batch` | `POST` | `OSGB_BATCH_SECRET` | Yalnızca cron/backend |
| `osgb-daily-batch` | `POST` | `OSGB_BATCH_SECRET` | Yalnızca cron/backend |

---

## 5. Standart Hata Sözleşmesi

| HTTP Kodu | Anlam | İstemci Davranışı |
|---|---|---|
| `400` / `422` | Doğrulama veya iş kuralı hatası | Retry yapma; kullanıcıya alan hatasını göster |
| `401` | Geçersiz/süresi dolmuş JWT | Tekil `refreshSession()` dene; yalnızca idempotent GET'i yenile; başarısızsa login'e yönlendir |
| `402` / `403` | Kota dolumu / paket veya RLS yetki reddi | Retry yapma; paket yükseltme veya yetki uyarısı göster |
| `404` | Kayıt/dosya bulunamadı | Retry yapma; listeyi yenile |
| `409` | Mükerrer kayıt veya `REQUEST_IN_FLIGHT` / idempotency çakışması | `REQUEST_IN_FLIGHT` ise kısa bekleme sonrası durumu sorgula |
| `429` | Rate limit aşıldı | Exponential backoff / kullanıcıyı beklet |
| `408` / `502` / `503` / `504` | Geçici ağ/sunucu kesintisi | Yalnızca idempotent GET veya aynı `x-idempotency-key` taşıyan AI isteklerinde sınırlı retry |

**JSON Hata Gövdesi:** `{ success: false, error: { code?: string, message: string, details?: string } }` veya `{ error: string }`. İstemciler ham HTML (502/504 gateway) yanıtlarını güvenli JSON ayrıştırıcı (`safeJsonParse`) ile karşılamalıdır.

---

## 6. Storage Bucket, Path ve Signed URL Sözleşmesi

- **Private Bucket'lar (Public URL KULLANILMAZ):** `safety_documents`, `certificate-files`, `dof-images`, `osgb-client-portal`, `manual-payment-receipts`.
- **Path Kuralları:**
  - `..`, `\\`, `//`, başlangıç/bitiş `/` ve ASCII kontrol karakterleri (`0x00-0x1F`, `0x7F`) reddedilir.
  - `safety_documents` organizasyon izolasyonu: `org/<organization_id>/...` veya doğrulanmış `firma-arsivi/<company_uuid>/...` ön eki zorunludur.
  - Maksimum istemci yükleme boyutu: `25 MB` (arşiv: `20 MB`), tehlikeli uzantılar (`.exe`, `.sh`, `.svg`, `.html`, `.js`, `.php` vb.) istemci + sunucu tarafında engellenir.
- **Signed URL Sözleşmesi:**
  - Varsayılan TTL: **900 saniye (15 dk)**, izin verilen aralık: **60 – 3600 saniye**.
  - Mobil istemciler signed URL'yi kalıcı veritabanında saklamamalı; yalnızca `storage://<bucket>/<path>` referansını saklayıp gösterim anında signed URL üretmelidir.

---

## 7. Sayfalama (Pagination) ve Realtime Bildirimler

- **Pagination:** PostgREST `Range` (`from..to`, varsayılan sayfa boyutu `25`, toplu çekim sayfa boyutu `500`, `count: "exact"`). Arama terimleri `sanitizeSearchTerm` (`[%_,()]` temizliği, maks 80 karakter) ile filtrelenir. Büyük listelerde (`>1000` satır) mobil için `created_at, id` tabanlı keyset pagination önerilir.
- **Realtime Bildirimleri:**
  - Tablo: `public.notifications`
  - Seçilen kolonlar: `id, user_id, type, category, title, message, action_url, action_label, related_id, related_table, is_read, read_at, priority, created_at, expires_at, metadata`
  - Kanal filtresi: `user_id=eq.<auth.uid()>` (RLS ile izole).
  - İstemci yaşam döngüsü: Uygulama arka plana alındığında (mobile background state) WebSocket bağlantısı serbest bırakılmalı, öne gelince delta sorgusu ile eşitlenmelidir.

---

## 8. API Versiyonlama Stratejisi

- Mevcut Edge Function yolları (`/functions/v1/<name>`) geriye dönük uyumlu tutulur (breaking change yasak; yalnızca additive alan eklenir).
- Mobil istemciler her istekte `x-client-platform: ios|android|web` ve `x-client-version: <semver>` başlıklarını göndermelidir (CORS allowlist başlıklarına ileride eklenecek).
- Kırıcı bir sözleşme değişikliği gerektiğinde mevcut fonksiyon korunarak `-v2` son ekli yeni endpoint açılmalı ve minimum desteklenen mobil sürüm kontrolü (`min_supported_version`) uygulanmalıdır.

---

## 9. Mobil İçin İleride Gerekecek Backend Geliştirmeleri (Öneri Listesi)

> Aşağıdaki maddeler Faz 4 kapsamında uygulanmamıştır; mobil fazda kontrollü migration + Edge Function olarak planlanmalıdır:

1. **Offline Senkronizasyon:** Saha DÖF / denetim / fotoğraf taslakları için istemci UUID'si (`client_mutation_id`), `updated_at` tabanlı optimistic locking (`If-Match` / `version` kolonu) ve idempotent upsert RPC'leri.
2. **Push Bildirimleri (FCM & APNs):** `user_push_tokens` tablosu (`user_id`, `platform`, `token`, `device_id`, `revoked_at`, RLS yalnızca kendi kullanıcısına açık) + `generate-notifications` veya ayrı `send-push-notification` worker entegrasyonu.
3. **Kamera ve Fotoğraf Yükleme:** Mobil istemcide EXIF GPS/meta temizliği + istemci tarafı sıkıştırma (`<= 2 MB` JPEG/WebP) + `dof-images` / `safety_documents` için kısa ömürlü imzalı upload URL (`createSignedUploadUrl`).
4. **QR Kod Doğrulama & Ekipman Tarama:** Mevcut `certificates-verify?code=...` endpoint'i mobil QR tarayıcı ile hemen uyumludur; ekipman/periyodik kontrol QR etiketleri için organizasyon-içi yetkili `equipment-lookup-by-qr` RPC'si eklenebilir.
5. **Biyometrik Giriş (FaceID / TouchID):** Backend değişikliği gerektirmez; Supabase `refresh_token` cihazın biyometrik kilitli Keychain/Keystore alanında saklanır, biyometrik onay sonrası `refreshSession()` çağrılır.
6. **Deep Linking (Universal Links / App Links):** Web domaininde `/.well-known/apple-app-site-association` ve `/.well-known/assetlinks.json` dosyalarının Vercel üzerinden sunulması (ör. `/verify/<code`, `/capa/<id>`, `/notifications`).
7. **Mobil OAuth Redirect:** Supabase Auth dashboard üzerinden doğrulanmış özel şema (`isgvizyon://auth/callback`) veya Universal Link redirect URL'sinin allowlist'e eklenmesi (PKCE zorunlu; canlı Auth ayarlarına şu aşamada dokunulmamıştır).
