# İSG Vizyon — Önceliklendirilmiş Kalan Teknik & Ticari Backlog

- **Tarih:** 2026-12-29
- **Amaç:** Faz 1–5 boyunca bilinçli olarak ertelenen veya sonraki ticari/mobil aşamalara bırakılan tüm maddelerin tek merkezde önceliklendirilmiş takip listesi.

---

## P0 — Ticari Ölçekleme Öncesi Zorunlu Operasyonel Maddeler

| # | Madde | Kategori | Bağımlılık / Not |
|---:|---|---|---|
| 1 | **PostgreSQL tam yedekleme + Storage nesne yedekleme + izole geri yükleme tatbikatı** | DR / Güvenlik | Ertelenen #1–#3. İlk ücretli kurumsal müşteriden önce RTO/RPO doğrulanmalı |
| 2 | **Portal hash-only migration (`20261227007000`), 2 aktif düz metin portal token temizliği ve legacy fallback kaldırma** | Güvenlik | Ertelenen #4–#6. Madde #1 yedeği alındıktan sonra uygulanmalı |
| 3 | **Türkiye ödeme sağlayıcısı entegrasyonu (iyzico Subscription API veya PayTR CAPI) + E-Fatura** | Ticari / Billing | Canlı Stripe aktif değil; Türkiye şirketi için zorunlu |
| 4 | **KVKK hukuki paket & DPA onayı (Aydınlatma, Sağlık verisi açık rıza, Yurt dışı aktarım — Gemini/Supabase/Vercel/Sentry)** | KVKK / Hukuk | Uzman hukukçu onayı gerektirir (`DATA_GOVERNANCE_REVIEW.md`) |

## P1 — Yüksek Öncelikli Performans, Güvenlik ve Doğrulama

| # | Madde | Kategori | Bağımlılık / Not |
|---:|---|---|---|
| 5 | **Faz 3 kapsamında hazırlanan 8 veritabanı indeksinin uygulanması** (`20261228001000_faz3_performance_indexes.sql`) | Performans | Ertelenen #7. Yedek sonrası SQL Editor'dan uygulanabilir |
| 6 | **`notifications` tablosundaki 533 MB fiziksel şişmenin bakımı (`VACUUM FULL` / `REINDEX` bakım penceresinde)** | Performans / Maliyet | Ertelenen #8. DB boyutunu ~710 MB → < 200 MB bandına indirir |
| 7 | **İzole staging/lokal Supabase üzerinde gerçek PostgreSQL yük testi (10–250 VU)** | Ölçeklenebilirlik | `scripts/load-test/run-load-test.mjs` hazır; Docker/staging ortamı gerekir |
| 8 | **Gerçek kullanıcı oturumu gerektiren 28 canlı entegrasyon testinin doğrulanması** | QA / Güvenlik | Ertelenen #15. Sentetik test hesapları ile `edgeFunctionSecurityIntegration.test.ts` |
| 9 | **`certificate_jobs` takılı 5 `processing` kaydının incelenmesi + `idle_in_transaction_session_timeout = 30s`** | Güvenilirlik | Canlı metadata taramasında tespit edildi |
| 10 | **AI çağrıları öncesi TCKN/telefon/e-posta PII uyarısı & opsiyonel maskeleme + Activepieces payload minimizasyonu** | KVKK | Düşük maliyetli yüksek veri koruma |
| 11 | **Frontend `expert` (`499,99 TRY`) planının `pricingCatalog.ts`/`billing.ts` ile hizalanması** | Ticari | Canlı `subscription_plans` tablosunda aktif |

## P2 — Orta Öncelikli Mimari, Altyapı ve Ürün Geliştirmeleri

| # | Madde | Kategori | Bağımlılık / Not |
|---:|---|---|---|
| 12 | **TOAST/base64 verilerinin Storage'a taşınması** | Performans / DB | Ertelenen #9. 1.000+ kullanıcı öncesi kritik |
| 13 | **Yüklenen dosyalar için antivirüs / karantina tarama hattı (ClamAV / harici tarama worker)** | Güvenlik | Ertelenen #10. Özellikle `osgb-client-portal` ve `safety_documents` |
| 14 | **PlatformAdmin operasyonel özet kartları (AI kota rezervasyon hataları, sertifika iş durumu, tenant Storage/cron özeti, destek talepleri)** | Operasyon | Mevcut `is_platform_admin` RPC modeliyle genişletilmeli (yeni `service_role` endpoint açılmadan) |
| 15 | **Mobil uygulama backend fazı:** offline sync (`client_mutation_id`), FCM/APNs `user_push_tokens`, kamera EXIF temizliği + signed upload URL, ekipman QR RPC, deep linking `.well-known`, mobil OAuth redirect allowlist | Mobil | `docs/architecture/MOBILE_BACKEND_CONTRACT.md` bölüm 9 |
| 16 | **Realtime yayın kararı (`notifications` tablosunun `supabase_realtime`'a eklenmesi veya mevcut SWR polling'in resmileştirilmesi)** | Mimari | Canlı `supabase_realtime` şu an boş (`[]`) |
| 17 | **Kademeli TypeScript `strict: true` geçişi** (`noImplicitAny`: 84 → `strictNullChecks`: 104 → `noUnusedLocals`: 251) | Kod Kalitesi | `FAZ4_TECHNICAL_DEBT_REPORT.md` yol haritası |

## P3 — Planlı Bakım ve Temizlik

| # | Madde | Kategori | Bağımlılık / Not |
|---:|---|---|---|
| 18 | **Kalan 832 ESLint `no-explicit-any` hatasının ve 108 uyarının kademeli azaltılması** | Teknik Borç | Ertelenen #14. Öncelik `osgbPlatform.ts` (162) ve `EvacuationEditor.tsx` (60) |
| 19 | **Kırıcı dev-tooling major yükseltmeleri (`vitest@5`, `vite@8`, `happy-dom@21`, `jsdom` devDep kaldırılması)** | Tedarik Zinciri | Ertelenen #11. Kalan 12 dev-only audit kaydını kapatır |
| 20 | **Referanssız 40 kaynak dosyasının, 17 shadcn primitive'in ve boş `"certificate-files bucket"` kaydının ekip onayıyla temizlenmesi** | Temizlik | Ertelenen #12–#13 |
| 21 | **Monolitik sayfaların (`ISGBot.tsx`, `BulkCAPA.tsx`, `RiskAssessmentEditor.tsx`, `CompanyManager.tsx`) alt hook/bileşenlere bölünmesi** | Mimari | Yeni özellik geliştirirken kademeli yapılmalı |
