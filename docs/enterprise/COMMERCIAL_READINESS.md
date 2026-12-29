# FAZ 5.5 & 5.8 — SaaS Billing, Commercial & Operational Readiness

- **Tarih:** 2026-12-29
- **Kapsam:** Mevcut abonelik/yetkilendirme mimarisi, Türkiye ödeme sağlayıcıları karşılaştırması ve PlatformAdmin / OSGB operasyonel hazırlık değerlendirmesi.

---

## 1. Mevcut Abonelik ve Yetkilendirme Durumu (Doğrulanmış)

### 1.1 Canlı `subscription_plans` Kataloğu (Salt Okunur Metadata)
| `plan_code` | Ad | Fiyat | Para Birimi | Periyot | Aktif | Canlı Kullanıcı Sayısı |
|---|---|---:|---|---|---|---|
| `free` | Free | 0 | TRY | monthly | `true` | **27** |
| `premium` | Premium | 200 | TRY | monthly | `true` | 0 |
| `osgb` | OSGB | 350 | TRY | monthly | `true` | 0 |
| `expert` | Uzman | 499,99 | TRY | monthly | `true` | 0 |

### 1.2 Backend Yetkilendirme Doğrulaması
- **Profil Hassas Alan Koruması:** Normal kullanıcılar `profiles.subscription_plan`, `subscription_status`, `role`, `is_platform_admin`, `organization_id` kolonlarını güncelleyemez (Faz 2.1 trigger + RLS aktif).
- **Atomik AI Kota & Özellik Limitleri:** Tüm 13 AI Edge Function sunucu tarafında `reserve_ai_quota` / `commit_ai_quota` / `refund_ai_quota` uygular; istemci `feature_usage` tablosuna yazamaz (Faz 2.2/2.3).
- **OSGB Yetki Koruması:** OSGB tablolarına erişim veritabanı seviyesinde aktif OSGB aboneliği / geçerli demo hakkı + organizasyon üyeliği ile sınırlandırılmıştır.
- **Süre Sonu Otomasyonu:** `expire-premium-trials` ve `expire-personal-trial-profiles` cron görevleri her 30 dakikada aktif ve başarılı (`succeeded`) çalışır.
- **Mevcut Ödeme Akışları:**
  1. **Manuel Havale/EFT:** Aktif RPC akışı (`create_manual_bank_transfer_payment_request`, `attach_manual_payment_receipt`, `review_manual_payment_request`) ve PlatformAdmin onay ekranı çalışır durumdadır.
  2. **Stripe Edge Functions (`billing-checkout`, `billing-portal`, `billing-webhook`):** Kod mevcuttur ancak canlı ödeme/Stripe secret yapılandırması aktif değildir.

---

## 2. Türkiye İşletmeleri İçin Ödeme Sağlayıcıları Karşılaştırması (2025–2026)

| Kriter | **iyzico (Subscription API)** | **PayTR (CAPI / Recurring)** | **Sipay (Recurring API)** | **Stripe** |
|---|---|---|---|---|
| **Türkiye Şirketi Uygunluğu** | **Tam uyumlu** (BDDK / TCMB lisanslı) | **Tam uyumlu** (BDDK / TCMB lisanslı) | **Tam uyumlu** (TCMB lisanslı) | **Türkiye şirketi desteklenmez** (ABD LLC / İngiltere Ltd gerekir) |
| **Abonelik / Tekrarlayan Ödeme** | Yerleşik Subscription API (plan, deneme süresi, otomatik tahsilat, retry, webhook) | Kart saklama (`utoken`/`ctoken`) + backend non-3D tekrarlayan tahsilat | Yerleşik tekrarlayan ödeme / abonelik API'si | Sektör standardı Stripe Billing (ancak TR şirketi yok) |
| **Webhook Güvenliği** | HMAC/imza doğrulamalı webhook | Hash doğrulamalı bildirim URL (`merchant_salt`) | İmzalı callback/webhook | `stripe-signature` HMAC |
| **API / SDK Desteği** | Güçlü REST + Türkçe/İngilizce dokümantasyon | İyi REST API + yaygın TR ekosistemi | Modern REST API | En gelişmiş SDK |
| **Ücret / Komisyon** | İşlem başı dinamik MDR + abonelik modülü aylık sabit ücreti (ilk 3 ay ücretsiz, sonrası ~199 TL/ay civarı — sözleşmeye göre değişir) | Sabit yazılım ücreti yok; işlem başı dinamik MDR | Hacim bazlı dinamik MDR; abonelik modülü sözleşmeye tabi | ~%2,9+$0,30 + kur dönüşüm + yabancı şirket muhasebe maliyeti |
| **İptal & İade** | API üzerinden tam/kısmi iade ve abonelik iptali | API üzerinden tam/kısmi iade | API üzerinden iptal/iade | Tam API desteği |
| **Mevzuat / Güvenlik** | PCI-DSS Level 1, 3D Secure ilk çekim + tokenized yenileme | PCI-DSS Level 1, 3D ilk çekim + non-3D token | PCI-DSS, TCMB uyumlu | PCI-DSS + yabancı vergi/e-fatura uyum yükü |

### Öneri (Ticari Geçiş Öncelik Sırası)
1. **Kısa vade (0 gün geliştirme):** Mevcut **Manuel Havale/EFT + PlatformAdmin onay** akışıyla ilk B2B/OSGB müşterileri hemen faturalanabilir.
2. **Otomatik kartlı SaaS aboneliği (Önerilen 1. aday):** Türkiye'de yerleşik şirket için **iyzico Subscription API** (yerleşik plan/deneme/retry/webhook motoru sayesinde en düşük bakım maliyeti); alternatif olarak yüksek hacimde daha düşük sabit maliyet için **PayTR CAPI** değerlendirilebilir.
3. **Eksik Ticari Maddeler:**
   - Seçilen TR sağlayıcı için `payment-checkout` + `payment-webhook` Edge Function entegrasyonu (mevcut `billing-webhook` desenini kullanarak, idempotent event tablosuyla).
   - E-Fatura / E-Arşiv entegrasyonu (Paraşüt / BizimHesap / GİB entegratörü).
   - KDV, kurumsal fatura bilgileri (VKN/TCKN, vergi dairesi) ve otomatik yenileme iptal/iade akışının uçtan uca testi.
   - `expert` (`499,99 TRY`) planının frontend katalog (`src/lib/billing.ts` / `pricingCatalog.ts`) ile tam hizalanması (şu an frontend'de ağırlıklı `free` / `premium` / `osgb` tanımlı).

---

## 3. Enterprise Admin & Operasyonel Yönetim Hazırlığı (Faz 5.8)

| Operasyonel İhtiyaç | Mevcut Durum | Kaynak / Açık |
|---|---|---|
| Toplam / aktif kullanıcı & günlük giriş trendi | **MEVCUT** | `PlatformAdmin.tsx` (`get_platform_admin_overview` RPC) |
| Abonelik fiyat / özellik / demo yönetimi | **MEVCUT** | `PlatformAdmin.tsx` (`pricing` & `payments` sekmeleri) |
| Manuel ödeme dekont inceleme (signed URL) | **MEVCUT** | `createManualPaymentReceiptSignedUrl` + `review_manual_payment_request` |
| Platform admin güvenlik guard & audit log | **MEVCUT** | `platform_admin_audit_logs` + `verify_platform_admin_guard` |
| OSGB müşteri/denetim/ziyaret yönetimi | **MEVCUT** | `OsgbDashboard`, `OsgbCompanies`, `osgbPlatform.ts` |
| Organizasyon & OSGB toplam sayısı kırılımı | **KISMEN** | Kullanıcı düzeyinde var; tenant bazlı özet kartı backlog'a eklendi |
| AI kullanım & başarısız rezervasyon izleme | **EKSİK (UI)** | Veri `ai_quota_reservations` ve `ai_function_logs` içinde mevcut; salt okunur admin özet RPC + kartı backlog'da |
| Başarısız / takılı sertifika işleri (`processing`: 5) | **EKSİK (UI)** | `certificate_jobs` tablosunda mevcut; admin uyarı kartı backlog'da |
| Tenant bazlı Storage tüketimi & Cron durumu | **EKSİK (UI)** | Supabase Dashboard'da görünür; platform admin read-only özet RPC'si backlog'da |
| Destek talebi / ticket yönetimi | **EKSİK** | Ticari ürün backlog'una eklendi |

> **Güvenlik İlkesi:** İstatistik göstermek için yeni `service_role` endpoint açılmamıştır; tüm admin özetleri mevcut `is_platform_admin` + guard doğrulamalı RPC modeli üzerinden genişletilmelidir.
