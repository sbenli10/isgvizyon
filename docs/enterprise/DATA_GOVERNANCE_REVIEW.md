# FAZ 5.7 — KVKK & Enterprise Data Governance Technical Review

- **Tarih:** 2026-12-29
- **Hukuki Uyarı:** Bu belge **teknik veri yönetimi değerlendirmesidir**; hukuki uygunluk garantisi veya hukuk mütalaası yerine geçmez. Aşağıda `[HUKUK İNCELEMESİ GEREKLİ]` ile işaretlenen maddeler KVKK uzmanı hukukçu tarafından onaylanmalıdır.

---

## 1. Teknik Veri Yönetimi Değerlendirmesi

| Alan | Mevcut Teknik Durum | Değerlendirme & Risk |
|---|---|---|
| **Kiracı İzolasyonu & RBAC** | Tüm iş tablolarında `organization_id` + PostgreSQL RLS + `protect_profile_sensitive_fields` trigger aktif (Faz 2.1/2.9) | **GÜÇLÜ** — yetki yükseltme ve çapraz organizasyon erişimi backend'de engelli |
| **Özel Nitelikli Kişisel Veriler (Sağlık / İş Kazası)** | `health-surveillance-files` (`private`), `incident-files` (`private`), `incident_sensitive_access_logs` mevcut | **ORTA** — depolama private ve erişim loglu; alan bazlı ek şifreleme ve saklama/imha otomasyonu henüz yok `[HUKUK İNCELEMESİ GEREKLİ]` |
| **Storage & Signed URL** | 18/20 bucket `private` (yalnızca `avatars` ve `company-logos` public); `safety_documents` organizasyon ön eki zorunlu; Signed URL TTL `60–3600 sn` (varsayılan 15 dk) | **GÜÇLÜ** — ancak ertelenen 2 düz metin portal tokenının temizliği + antivirüs taraması beklemede |
| **Veri Dışa Aktarma & Silme Hakları** | `src/pages/DataPrivacy.tsx` + `data_privacy_requests` tablosu (KVKK m.11: görüntüleme, JSON dışa aktarma, düzeltme, silme, itiraz) mevcut | **ORTA** — kullanıcı talep kaydı ve kendi JSON export'u var; tam otomatik/onaylı hesap silme & anonimleştirme iş akışı doğrulanmalı `[HUKUK İNCELEMESİ GEREKLİ]` |
| **Audit Trail** | Canlıda **15 denetim/log tablosu** mevcut (`audit_logs`, `platform_admin_audit_logs`, `incident_sensitive_access_logs`, `ai_function_logs`, `data_privacy_requests`, `email_logs`, vb.) | **İYİ** — değiştirilemez (append-only) saklama süresi politikası ve otomatik log temizliği tanımlanmalı |
| **Sentry Telemetrisi (Harici Aktarım)** | **Faz 5.3/5.7'de sertleştirildi:** `sendDefaultPii: false`, `beforeSend` & `beforeBreadcrumb` JWT/Bearer/e-posta/TC/cookie temizliği, `AuthContext` yalnızca pseudonymized `user.id` gönderir | **İYİLEŞTİRİLDİ** — yine de Sentry sunucu bölgesi (EU/DE ingest önerilir) yurt dışına aktarım kapsamında değerlendirilmeli `[HUKUK İNCELEMESİ GEREKLİ]` |
| **Harici AI Sağlayıcıları (Google Gemini)** | 13 AI Edge Function sadece ilgili analiz bağlamını gönderir; ancak serbest metin veya fotoğraf/PDF yüklemelerinde kullanıcılar yanlışlıkla TC kimlik no, çalışan adı veya sağlık bilgisi girebilir | **YÜKSEK DİKKAT** — kullanıcı arayüzünde "kişisel veri / TC kimlik yüklemeyiniz" uyarısı, mümkün olan çağrılarda PII maskeleme (TCKN/e-posta/telefon) ve Google API Veri İşleme Sözleşmesi (DPA) gereklidir `[HUKUK İNCELEMESİ GEREKLİ]` |
| **Activepieces Webhook Entegrasyonu** | Canlıda harici webhook mevcut (dokunulmadı); gönderilen yük içeriğinde gereksiz kişisel veri bulunmaması için veri minimizasyonu gözden geçirilmeli | **ORTA** — yalnızca gerekli teknik kimlik/olay alanları gönderilmeli, sözleşme/DPA kontrol edilmeli `[HUKUK İNCELEMESİ GEREKLİ]` |
| **Uygulama Logları (`structuredLog`, `userFacingError`)** | Faz 4 & 5 ile `structuredLog` + `sanitizeLogContext` üzerinden token, şifre, e-posta, telefon, TC no, IBAN redaksiyonu aktif; production build `esbuild.drop: ['console', 'debugger']` uygular | **GÜÇLÜ** |

---

## 2. Veri Sorumlusu / Veri İşleyen Teknik Kontrol Listesi

### Teknik Önlemler (Mühendislik Sahipliğinde)
- [x] Çok kiracılı organizasyon izolasyonu (RLS + Storage prefix)
- [x] Hassas profil kolon koruması ve atomik kota kontrolleri
- [x] Sentry `sendDefaultPii: false` + `beforeSend`/`beforeBreadcrumb` PII/secret temizliği + `user.id` minimizasyonu (Faz 5)
- [x] Log sanitizasyonu (`structuredLog`, `userFacingError`)
- [ ] AI çağrıları öncesi TCKN / telefon / e-posta için opsiyonel istemci/Edge PII uyarı ve maskeleme filtresi
- [ ] Veri saklama ve imha otomasyonu (yasal İSG saklama süreleri — örn. sağlık/kaza kayıtları 15 yıl — ile uyumlu arşiv/anonimleştirme)
- [ ] Ertelenen portal hash-only migration ve düz metin token temizliği
- [ ] Yüklenen dosyalar için antivirüs / karantina taraması
- [ ] Activepieces webhook payload minimizasyonu incelemesi

### Hukuki / İdari Belgeler (`[HUKUK İNCELEMESİ GEREKLİ]`)
- [ ] KVKK Aydınlatma Metni (çalışan, İSG uzmanı, OSGB müşterisi rolleri için ayrı)
- [ ] Özel Nitelikli Kişisel Veri (Sağlık) İşleme ve Açık Rıza / Yasal İstisna (6331 s.K. & KVKK m.6) metinleri
- [ ] Veri İşleyen Sözleşmesi (DPA) — OSGB/Kurumsal müşterilerle İSG Vizyon arasında
- [ ] Yurt Dışına Veri Aktarımı Değerlendirmesi (Supabase, Vercel, Google Gemini API, Sentry, Resend, Activepieces — KVKK m.9 Standart Sözleşme / Kurul bildirimi)
- [ ] VERBİS kayıt kontrolü ve 72 saatlik Kişisel Veri İhlali Bildirim Prosedürü
- [ ] Saklama ve İmha Politikası (yasal İSG süreleriyle uyumlu)
