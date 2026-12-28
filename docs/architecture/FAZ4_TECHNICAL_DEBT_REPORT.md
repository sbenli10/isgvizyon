# FAZ 4 — Technical Debt, Strict-Mode Roadmap & Cleanup Report

- **Tarih:** 2026-12-28
- **Dal:** `architecture/faz-4-technical-debt`
- **Taban:** `origin/main` @ `0b0ac68`

---

## 1. Giderilen P0 / P1 Teknik Borçlar

### 1.1 Gerçek Üretim Hatası Giderimi
- **`src/lib/reportsWordExport.ts` — Bozuk `sanitizeFileName` Regex'i:** Önceki kopya fonksiyon (`value.replace(/[^ws-]/g, "").trim().replace(/s+/g, "-")`) `\w` ve `\s` kaçış karakterlerini kaybettiği için Word dışa aktarım dosya adlarından `w`, `s`, `-` dışındaki tüm karakterleri siliyordu. Merkezi `src/lib/formatters.ts` içindeki `sanitizeFileName` ile düzeltildi.
- **`src/lib/userFacingError.ts` — `"profiles"` Alt-Dize Yanlış Sınıflandırması ve Ham Hata Loglaması:**
  - `matches(text, [..., "file", ...])` kontrolü `"profiles"` kelimesindeki `"file"` alt-dizesiyle eşleşerek PostgreSQL `profiles` tablosu hatalarını yanlış biçimde `"storage"` (`Dosya işlemi tamamlanamadı`) olarak sınıflandırıyordu; kelime sınırı (`\b`) + teknik metin önceliği ile düzeltildi.
  - `notifyUserFacingError` içindeki ham `console.error(options.logLabel, error)` çağrısı `structuredLog("error", ...)` üzerinden geçirildi; JWT, Bearer token ve hassas anahtarların loglara sızması engellendi.
  - Mükerrer `invalid login credentials` ve `email not confirmed` blokları temizlendi.

### 1.2 Döngüsel Bağımlılık Giderimi (1 → 0)
- `src/lib/suggestionLedger.ts` ↔ `src/lib/suggestionLedgerCatalog.generated.ts` arasındaki tek döngüsel import, saf tiplerin `src/lib/suggestionLedgerTypes.ts` dosyasına çıkarılması ve `suggestionLedger.ts`'den geriye dönük uyumlu re-export edilmesi ile sıfırlandı.
- `src/test/phase4ArchitectureAndQuality.test.ts` içine kalıcı regresyon testi eklendi.

### 1.3 Ortak Kod ve Modüler Ayrıştırma
- **`src/lib/formatters.ts`:** `sanitizeFileName`, `hasControlCharacters`, `stripXmlControlCharacters`, `formatDateTr`, `formatDateTimeTr`, `formatCurrencyTr`, `formatNumberTr`, `formatFileSizeTr`, `getErrorMessage`, `triggerBlobDownload`.
- **`src/lib/` içindeki 21 mükerrer `sanitizeFileName` kopyası** tek merkezi fonksiyona taşındı (`csvExport.ts` de `triggerBlobDownload` kullanacak şekilde sadeleştirildi).
- **`src/lib/safetyLibraryHelpers.ts`:** `SafetyLibrary.tsx` içinden 217 satır saf tip, sabit ve normalizasyon mantığı ayrıştırıldı.
- **`src/lib/platformAdminTypes.ts`:** `PlatformAdmin.tsx` içinden 190 satır saf tip ve başlangıç state tanımları ayrıştırıldı.
- **`src/lib/supabaseRpc.ts`:** Generated `types.ts` dışındaki canlı RPC ve tablolar için `supabase as any` kullanımını ortadan kaldıran `callUntypedRpc` ve `fromUntypedTable` yardımcıları eklendi (`billing.ts` ve `PlatformAdmin.tsx` içindeki 28 adet `as any` kaldırıldı).

### 1.4 TypeScript ve ESLint Sertleştirme
- **4 adet `ERR:no-control-regex` → 0:** `safeSpreadsheet.ts`, `storageHelper.ts`, `storageObject.ts`, `phase21DatabaseAndStorageRls.test.ts`.
- **218 adet `catch (err: any)` → 0:** Tüm `src/` uygulama dosyalarında `catch (err: unknown)` + `getErrorMessage` dönüşümü tamamlandı; `BlueprintAnalyzer.tsx` ve `CompanyManager.tsx` içindeki ham `stack`/`details`/`hint` loglamaları `structuredLog` ile güvenli hale getirildi.
- **`src/pages/ADEPPlans.tsx`:** Artık gereksiz kalan dosya-seviyesi `/* eslint-disable @typescript-eslint/no-explicit-any */` direktifi kaldırıldı (27 → 26).
- **8 dosyadaki gizli UTF-8 BOM (`\uFEFF`) karakterleri** temizlendi.

### 1.5 API ve Sistem Dayanıklılığı
- **`src/lib/ai/invokeEdgeFunction.ts`:** `timeoutMs` (varsayılan 90 sn), `signal?: AbortSignal`, HTTP status yayılımı, geçersiz/non-object yanıt koruması ve aynı `x-idempotency-key` ile güvenli retry doğrulaması eklendi.
- **`src/lib/certificateApi.ts`:** Boş oturum tokenı ön kontrolü (401), 30 sn `AbortSignal.timeout`, HTML 502/504 yanıtlarında `SyntaxError` önleyen `safeJsonParse`, HTTP status yayılımı, yalnızca idempotent `GET` endpoint'lerinde `retryIdempotent` (POST mutasyonlarında otomatik retry YOK) ve `(item: any)` kaldırma tamamlandı.
- **`src/integrations/supabase/client.ts`:** 401 sonrası tekil token yenileme ardından yapılan idempotent yeniden denemeye de `withTimeout(...)` sarmalaması eklendi.

---

## 2. Kademeli TypeScript `strict: true` Geçiş Yol Haritası

Mevcut `tsconfig.app.json` (`strict: false`) üzerinde ölçülen kesin açık sayıları:

| Aşama | Derleyici Bayrağı | Mevcut Hata Sayısı | Önerilen Uygulama |
|---|---|---:|---|
| Adım 1 | `noImplicitAny: true` | **84** | Öncelikle `src/lib/` ve `src/hooks/` içindeki implicit parametreleri tiplendirip etkinleştir |
| Adım 2 | `strictNullChecks: true` | **104** | Opsiyonel Supabase satır alanları ve form state'lerinde null guard ekle, ardından aç |
| Adım 3 | `noUnusedLocals: true` | **251** | İkon/hook kalıntılarını temizleyip etkinleştir |
| Adım 4 | `strict: true` | Adım 1–2 sonrası minimal | Tüm alt bayraklar kapandıktan sonra tek bayrakta birleştir |

---

## 3. Bağımlılık Temizliği ve Dev-Only Audit Durumu (Faz 4.8)

### Kaldırılan Kullanılmayan Bağımlılıklar
- `@tailwindcss/typography` (devDependency): `tailwind.config.ts` ve `src/` içinde 0 referans; kaldırılmasıyla `postcss-selector-parser` kaynaklı **2 moderate dev açığı kapandı**.
- `terser` (devDependency): `vite.config.ts` `minify: "esbuild"` kullandığından 0 referans.

### Kalan Dev-Only Audit Kayıtları (`npm audit --omit=dev` = **0 açık**)
Toplam dev-only açık sayısı **14 → 12**'ye düştü (2 moderate, 6 high, 4 critical — tamamı yalnızca yerel geliştirme/test araçları; production bundle'a dahil olmaz):
- `vitest` / `@vitest/mocker` / `tinypool` → `vitest@5.x` breaking major gerektirir (öneri: ayrı Faz 5/tooling PR'ı).
- `vite` / `esbuild` → `vite@8.x` breaking major gerektirir (öneri: ayrı tooling PR'ı).
- `happy-dom` → `21.x` major güncelleme gerektirir.
- `jsdom` / `parse5` (devDependency) + `canvas` / `@mapbox/node-pre-gyp` / `tar` → Vitest `happy-dom` kullandığından `jsdom` devDependency'si ileride kaldırılabilir; `overrides.fabric.jsdom.parse5` kuralı prod güvenliği için korunmuştur.

---

## 4. İnceleme Sonrası Temizlik Adayları (Otomatik Silinmeyenler)

Aşağıdaki dosyalar `src/`, `tests/`, `scripts/` ve `chrome-extension/` genelinde statik/dinamik referansa sahip görünmemektedir. Olası paralel geliştirme veya planlı modül kullanımını kırmamak için otomatik silinmemiştir:

- **Eski / Çift Sayfa Adayları (2):** `src/pages/Finance.tsx`, `src/pages/OSGBDocuments.tsx`
- **Eski Kota / Paywall Adayları (2):** `src/lib/featureLimits.ts` (eski atomik olmayan `increment_my_feature_usage` RPC'sine bakar), `src/hooks/usePaywall.ts`
- **Ayrık Bileşen / Yardımcı Adayları (36):**
  - `src/components/HighRiskSectionBoundary.tsx`, `InspectionRow.tsx`, `MetricCard.tsx`, `NotificationWidget.tsx`, `WorkspaceSwitcher.tsx`
  - `src/components/adep/`: `ADEPChecklistsTab.tsx`, `ADEPDrillsTab.tsx`, `ADEPEquipmentTab.tsx`, `ADEPLegalReferencesTab.tsx`, `ADEPPreventiveMeasuresTab.tsx`, `ADEPRACITab.tsx`, `ADEPRiskSourcesTab.tsx`
  - `src/components/dashboard/RiskDistributionChart.tsx`, `src/components/evacuation-editor/EditorToolbar.tsx`, `PropertiesPanel.tsx`
  - `src/components/isg-bot/`: `AuditReadiness.tsx`, `ISGBotCommandCenter.tsx`, `ISGBotDashboard.tsx`, `RiskAnalyzer.tsx`
  - `src/components/marketing/FinalCTASection.tsx`, `src/components/osgb/OsgbCompany360Panel.tsx`, `src/components/ppe/PpeDeliveryFormDialog.tsx`
  - `src/lib/`: `aiEvacuationImageGenerator.ts`, `assignmentPdfGenerator.ts`, `canvasAIImporter.ts` (43 `any`), `ppeDeliveryWordGenerator.ts`, `riskAssessmentOfficialDocx.ts`
  - `src/utils/`: `buildADEPPDFData.ts`, `generateADEP.ts` (19 `any`), `generateAnnualPlanPDF.ts`, `naceClassifier.ts`, `naceImport.ts`, `nearbyPlaces.ts`, `pdfGenerator.ts`, `qrCodeGenerator.ts`, `teamValidator.ts`
- **Kullanılmayan shadcn/ui Primitive Adayları (17):** `aspect-ratio`, `breadcrumb`, `calendar`, `carousel`, `chart`, `context-menu`, `drawer`, `form`, `hover-card`, `input-otp`, `menubar`, `navigation-menu`, `pagination`, `radio-group`, `resizable`, `toggle-group`, `use-toast`.
- **Stale Konfigürasyon Notu:** `vite.config.ts` içindeki `test: { environment: "jsdom" }` bloğu `vitest.config.ts` (`happy-dom`) tarafından ezilmektedir; sonraki tooling temizliğinde kaldırılabilir.
