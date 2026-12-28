# FAZ 4.1 — Software Architecture & Technical Debt Baseline

- **Tarih:** 2026-12-28
- **Hedef Dal:** `architecture/faz-4-technical-debt` (taban: `origin/main` @ `0b0ac68`)
- **Proje:** İSG Vizyon / Denetron Safety Suite (React 18 + TypeScript + Vite + Supabase + Vercel)
- **Başlangıç Performans Referansı (Faz 3):** Initial JS `625.30 KB` (raw) / `195.89 KB` (gzip) / `164.08 KB` (brotli), Entry `index-*.js` `181.17 KB`, Build `27.84 s`, `203/203` aktif yerel test, `npm audit --omit=dev` = `0` açık.

---

## 1. Ölçülen Mimari Metrikler (Öncesi)

| Metrik | Ölçülen Değer | Not |
|---|---:|---|
| Toplam uygulama dosyası (`src/`, test hariç) | **465** | `210.354` satır |
| Toplam test dosyası (`src/`) | **44** | 41 aktif, 203 aktif test + 28 atlanan canlı entegrasyon |
| Açık `any` kullanımı (`src/`, `types.ts` ve testler hariç) | **1.061** | `: any` = 533, `as any` = 512, `<any>` = 16 |
| `catch (err: any)` blokları | **218** | Tamamı `unknown` + güvenli helper ile değiştirilebilir |
| `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` | **0 / 0 / 0** | Temiz |
| `eslint-disable*` direktifleri | **27** | 16 dosyada |
| ESLint (`npx eslint src`) toplam hata | **1.076** | `@typescript-eslint/no-explicit-any`: 1.072, `no-control-regex`: 4 |
| ESLint (`npx eslint src`) toplam uyarı | **108** | `react-hooks/exhaustive-deps`: 87, `react-refresh/only-export-components`: 21 |
| TypeScript strictness açığı (`tsconfig.app.json`) | `--noImplicitAny`: **84**, `--strictNullChecks`: **104**, `--noUnusedLocals`: **251** | `strict: false` durumunda mevcut `typecheck`: 0 hata |
| Circular dependency (`src/`) | **1** | `suggestionLedger.ts` ↔ `suggestionLedgerCatalog.generated.ts` |
| `console.log` (`src/`, test hariç) | **130** | Production build `esbuild.drop` ile temizler, ancak dev/test gürültüsü oluşturur |
| `sanitizeFileName` tekrarları (`src/`) | **33** dosya | `src/lib/reportsWordExport.ts:27` içinde bozuk regex bug'ı tespit edildi (`[^ws-]`) |
| `toLocaleDateString("tr-TR")` tekrarları | **62** dosya | Standartlaştırılmamış tarih formatlama |
| `toLocaleString("tr-TR")` / `Intl.NumberFormat("tr-TR")` | **27 / 8** dosya | Standartlaştırılmamış tarih-saat/para formatlama |
| Doğrudan `supabase.functions.invoke(...)` çağrıları | **14** dosya | Farklı hata/timeout yaklaşımları |
| Doğrudan `.createSignedUrl(...)` çağrıları | **16** dosya | Merkezi `storageObject.ts` yanında dağınık çağrılar |
| Kullanılmayan prod bağımlılık (`dependencies`) | **0** / 65 | Tüm 65 prod bağımlılık referanslı |
| Kullanılmayan dev bağımlılık adayları (`devDependencies`) | **2** kesin (`@tailwindcss/typography`, `terser`) | `postcss` Tailwind zincirince dolaylı kullanılır |
| `npm audit --omit=dev` (Production) | **0** açık | Temiz |
| `npm audit` (Dev dahil toplam) | **14** açık (4 moderate, 6 high, 4 critical) | Tamamı dev araçları (`vitest`, `vite/esbuild`, `happy-dom`, `jsdom/parse5`, `@tailwindcss/typography`, `canvas/tar`) |
| Referanssız `src/` dosya adayları (UI primitive hariç) | **40** dosya | İnceleme gerektiren adaylar (otomatik silinmez) |

---

## 2. En Büyük 20 TypeScript/TSX Dosyası

| # | Dosya | Satır | Boyut (KB) | Sınıflandırma |
|---:|---|---:|---:|---|
| 1 | `src/lib/risk/manualRiskLibrary.ts` | 9.727 | 415.2 | Statik veri kataloğu (refactor gerekmez) |
| 2 | `src/pages/ISGBot.tsx` | 6.719 | 286.7 | Monolitik sayfa (P1 — kademeli bölme adayı) |
| 3 | `src/pages/BulkCAPA.tsx` | 6.210 | 249.9 | Monolitik sayfa (P1 — kademeli bölme adayı) |
| 4 | `src/pages/RiskAssessmentEditor.tsx` | 5.169 | 241.4 | Monolitik sayfa (P1 — 56 ESLint hatası) |
| 5 | `src/components/RiskAssessmentWizard.tsx` | 5.105 | 203.6 | Monolitik wizard (P2) |
| 6 | `src/lib/osgbPlatform.ts` | 4.165 | 139.4 | Servis monoliti (P1 — 162 `any` hatası) |
| 7 | `src/components/profile/ProfileFeatureTabs.tsx` | 4.076 | 208.9 | Çok sorumluluklu bileşen (P1) |
| 8 | `src/integrations/supabase/types.ts` | 3.884 | 124.3 | Generated Supabase tipleri (elle değiştirilmez) |
| 9 | `src/pages/CompanyManager.tsx` | 3.542 | 157.1 | Monolitik sayfa (P1 — 29 ESLint hatası) |
| 10 | `src/pages/WorkInstructions.tsx` | 3.130 | 210.0 | Monolitik sayfa (P2) |
| 11 | `src/lib/suggestionLedgerCatalog.generated.ts` | 3.007 | 106.9 | Generated katalog (circular import içeriyor — P0) |
| 12 | `src/utils/naceDatabase.ts` | 2.912 | 834.4 | Statik NACE veri kataloğu |
| 13 | `src/pages/Settings.tsx` | 2.749 | 121.2 | Monolitik sayfa (P2 — 28 `any`) |
| 14 | `src/pages/CertificatesDashboard.tsx` | 2.492 | 107.3 | Monolitik sayfa (P2 — 28 `any`) |
| 15 | `src/pages/IncidentManagement.tsx` | 2.443 | 88.5 | Büyük CRUD sayfası (P2) |
| 16 | `src/pages/AssignmentLetters.tsx` | 2.430 | 95.4 | Büyük belge sayfası (P2 — 30 `any`) |
| 17 | `src/pages/EvacuationEditor.tsx` | 2.428 | 81.5 | Canvas editörü (P1 — 60 `any`) |
| 18 | `src/pages/PlatformAdmin.tsx` | 2.245 | 109.4 | Yönetim paneli (P1 — saf tipler/varsayılanlar ayrıştırılabilir) |
| 19 | `src/pages/AnnualPlans.tsx` | 2.215 | 91.6 | Büyük planlama sayfası (P2) |
| 20 | `src/pages/CAPA.tsx` | 2.015 | 107.7 | Büyük DÖF sayfası (P2 — 16 `any`) |

---

## 3. Önceliklendirilmiş Bulgular (P0 / P1 / P2 / P3)

### P0 — Kritik (Hemen Giderilecek)
1. **Gerçek Üretim Hatası — Bozuk `sanitizeFileName` Regex'i (`src/lib/reportsWordExport.ts:27`):** `value.replace(/[^ws-]/g, "").trim().replace(/s+/g, "-")` ifadesinde `\w` ve `\s` ters eğik çizgileri eksik olduğundan Word dışa aktarım dosya adlarındaki `w`, `s`, `-` dışındaki tüm karakterler silinmektedir.
2. **Hata Loglarında Ham Obje Sızıntısı Riski (`src/lib/userFacingError.ts:252`):** `notifyUserFacingError` içinde `console.error(options.logLabel, error)` çağrısı `structuredLog` / `sanitizeLogContext` filtresinden geçmeden ham hata nesnesini loglamaktadır. Ayrıca `TECHNICAL_TEXT_PATTERNS` içinde `bearer`, `eyJ`, `pgrst`, `postgres`, `service_role`, `api_key` desenleri eksiktir.
3. **Edge Function / Sertifika API Dayanıklılık Açıkları (`src/lib/certificateApi.ts`, `src/lib/ai/invokeEdgeFunction.ts`, `src/integrations/supabase/client.ts`):**
   - `certificateApi.ts` ham `fetch()` + doğrudan `await response.json()` kullanır; 502/504 HTML gateway yanıtında ham `SyntaxError` fırlatır, HTTP `status` kodunu hataya eklemez, zaman aşımı (`AbortSignal`) yoktur ve boş erişim tokenı ile `Bearer ` gönderir.
   - `invokeEdgeFunction.ts` için istemci tarafı `timeoutMs` ve `signal` desteği eksiktir.
   - `supabase/client.ts` 401 token yenilemesi sonrası yapılan idempotent yeniden denemede `withTimeout(...)` sarmalamasını atlamaktadır.
4. **Döngüsel Bağımlılık (Circular Dependency):** `src/lib/suggestionLedger.ts` ↔ `src/lib/suggestionLedgerCatalog.generated.ts` arasında tek yönlü tip paylaşımı yüzünden döngüsel import oluşmaktadır.

### P1 — Yüksek (Faz 4 Kapsamında Hedeflenenler)
1. **33 Dosyada Tekrarlanan `sanitizeFileName` ve Dağınık Formatlama Yardımcıları:** Tüm Word/PDF dışa aktarım modülleri arasında kopyalanmış `sanitizeFileName` fonksiyonları ortak `src/lib/formatters.ts` altında toplanmalıdır.
2. **4 Adet `ERR:no-control-regex` ESLint Hatası:** `safeSpreadsheet.ts`, `storageHelper.ts`, `storageObject.ts`, `phase21DatabaseAndStorageRls.test.ts` dosyalarında kontrol karakteri regex'leri kod noktası tabanlı saf yardımcı fonksiyonlara taşınmalıdır.
3. **218 Adet `catch (err: any)` ve Çekirdek Modüllerde Yüksek `no-explicit-any` Yoğunluğu:** ESLint hatalarının %99.6'sı (`1.072 / 1.076`) `no-explicit-any` kaynaklıdır. `catch (error: unknown)` dönüşümü ve çekirdek servis modüllerindeki güvenli tiplendirme ile önemli ölçülebilir düşüş sağlanmalıdır.
4. **Modüler Ayrıştırma İhtiyacı (`SafetyLibrary.tsx`, `PlatformAdmin.tsx`):** Sayfa dosyalarının içine gömülü saf veri normalizasyonu, tip sözleşmeleri ve varsayılan durum tanımları bağımsız, test edilebilir modüllere ayrılmalıdır.
5. **Web + Mobil Ortak Backend Sözleşmesinin Eksikliği:** Android/iOS ekibiyle paylaşılan doğrulanmış bir API/Auth/Storage/Kota sözleşmesi dokümanı henüz mevcut değildir (`MOBILE_BACKEND_CONTRACT.md`).

### P2 — Orta (Kademeli Plan / Belgelenecek)
1. **TypeScript `strict: true` Geçişi:** `noImplicitAny` (84), `strictNullChecks` (104), `noUnusedLocals` (251) toplamda 439 hatayı yönetilebilir 3 aşamalı bir yol haritasıyla kapatmak gerekir (körlemesine tek seferde açılmaz).
2. **Monolitik Sayfalar (`ISGBot`, `BulkCAPA`, `RiskAssessmentEditor`, `CompanyManager`, `osgbPlatform.ts`):** UI davranışını bozmadan sonraki iterasyonlarda alt hook/bileşen bölünmesi planlanmalıdır.
3. **14 Dev-Only Bağımlılık Uyarısı ve Kullanılmayan `devDependencies`:** `@tailwindcss/typography` (2 moderate `postcss-selector-parser` açığının kaynağı) ve `terser` kullanılmamaktadır. `vitest`/`vite`/`happy-dom`/`jsdom` major güncellemeleri Faz 4.8 kapsamında risk analizi ile raporlanacaktır.

### P3 — Düşük (İzleme / İnceleme Adayları)
1. **40 Referanssız `src/` Dosyası ve 17 Kullanılmayan shadcn UI Bileşeni:** Çoğu legacy (`featureLimits.ts`, `Finance.tsx`, `OSGBDocuments.tsx`) veya aşamalı özellik adaylarıdır; otomatik silinmeden ekip inceleme listesine alınacaktır.
2. **87 `react-hooks/exhaustive-deps` ve 21 `react-refresh/only-export-components` Uyarısı:** Risk oluşturmayan dosyalar kademeli olarak temizlenmelidir.
