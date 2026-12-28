# Faz 3 — Performans ve Kaynak Optimizasyonu Raporu

**Tarih:** 2026-12-28  
**Referans Taban (`origin/main`):** `614d0c8`  
**Çalışma Dalı:** `performance/faz-3-optimization`  
**Supabase Proje ID:** `elmdzekyyoepdrpnfppn`

---

## 1. Alt Faz Durum Özeti

| Alt Faz | Durum | Özet |
|---|---|---|
| **Faz 3.1 — Performance Baseline** | **TAMAMLANDI** | `dist/` raw/gzip/brotli ölçümü, canlı TTFB (3 örnek), canlı salt okunur `pg_stat_statements` / `pg_stat_user_tables` / `pg_indexes` / `cron.job` (`jobid=8`) analizi → `docs/performance/FAZ3_BASELINE.md`. |
| **Faz 3.2 — Frontend & Bundle Optimization** | **TAMAMLANDI** | `@sentry/react` idle dinamik yükleme (`436 KB` çıkarıldı), `AppLayout` + `OsgbAccessGate` + `FeatureAccessGate` + `CookieConsent` + `SentryRuntimeContext` + `SupabaseServiceStatusOverlay` lazy splitting, fonksiyonel `manualChunks(id)` (`charts-vendor` & `pdf-export-vendor` sızıntısı ve 140 ikon chunk waterfall'ı önlendi), Google Fonts Inter 6 → 4 ağırlık. Initial JS **-%36.78** küçüldü. |
| **Faz 3.3 — Supabase & PostgreSQL Optimization** | **TAMAMLANDI** *(Canlıya Uygulanmadı)* | Gerçek `pg_stat_*` ve `pg_indexes` verisine dayalı, mevcut indekslerle çakışmayan 8 hedefli composite/partial indeks + `notifications` (533 MB bloat) bakım kılavuzu hazırlandı → `docs/performance/FAZ3_DATABASE_RECOMMENDATIONS.sql` ve `supabase/migrations/20261228001000_faz3_performance_indexes.sql`. Yedekleme ertelendiği için canlıya uygulanmadı. |
| **Faz 3.4 — Cache & API Optimization** | **TAMAMLANDI** | Merkezi `src/lib/queryClient.ts` (`QUERY_STALE_TIMES` katmanları, tenant-izole `queryKeys`, exponential backoff, sıfır-bağlılık `registerCacheClearer` + `clearAllClientCaches()`), kullanıcı-kapsamlı `billing.ts` cache + 10 dk katalog TTL, `useNotifications.ts` explicit kolon projeksiyonu ve `AuthContext.tsx` çıkış/kullanıcı değişiminde atomik cache temizliği. |
| **Faz 3.5 — React Render & Memory Optimization** | **TAMAMLANDI** | `AuthContext.Provider` `useMemo`/`useCallback` stabilizasyonu (50+ tüketicide gereksiz re-render engellendi), `SentryRuntimeContext` `!sentryEnabled` erken çıkış + 300 ms `resize` debounce, `useNotifications` dinleyici 0'a inince Realtime kanal temizliği, `ComplianceReport.tsx` `URL.revokeObjectURL` eklenmesi (`CanvasWorkspace.tsx` `canvas.dispose()` mevcut doğrulandı). |
| **Faz 3.6 — Large Dataset Optimization** | **TAMAMLANDI** | `safeSpreadsheet` + `slicePage` için 100 / 1.000 / 10.000 satırlık sentetik benchmark (`src/test/phase3PerformanceRegressions.test.ts`), canlı veritabanına sentetik veri yazmadan doğrulandı. |
| **Faz 3.7 — AI API & Resource Cost Optimization** | **GEREKSİZ (Doğrulandı — Ek Değişiklik Gerekmedi)** | 13/13 AI Edge Function denetlendi: 9/13 `lite` (`gemini-2.5-flash`), yalnızca kroki/fallback için Pro; tümünde `maxOutputTokens`, `maxBodyBytes`, `rateLimit`, atomik `reserve/commit/refund`, `x-idempotency-key`, istemci görsel sıkıştırma (`fileOptimizer.ts`) ve canlı `pg_cron` `jobid=8` (`succeeded`, `19.5 ms`) aktif. |
| **Faz 3.8 — Mobile & Browser Optimization** | **TAMAMLANDI** | Web listeleri/galerilerinde (`CompanyManager`, `EvacuationHistory`, `BulkCAPA`, `Inspections`, `Reports`) `loading="lazy" decoding="async"` ve `corporate.css`'te `@media (prefers-reduced-motion: reduce)` + dokunmatik tablo kaydırma (`overscroll-behavior-x: contain`). Kullanıcıya ait `mobile/` klasörüne dokunulmadı. |
| **Faz 3.9 — Final Benchmark & Regression** | **TAMAMLANDI** | `typecheck` (0 hata), `Vitest` (41/41 dosya, 203/203 geçti), `vite build` (`27.84s`), `npm audit --omit=dev` (0 açık), final bundle ölçümü, PR ve CI doğrulaması. |

---

## 2. Yapılan Temel Optimizasyonlar

### Frontend & Bundle (Faz 3.2)
- `src/lib/sentry.ts` + `src/main.tsx`: `@sentry/react` statik import'u kaldırılarak `requestIdleCallback` ile dinamik yüklemeye alındı; yüklenme öncesi çağrılar (`captureException`, `setUser`, `setTag`, `setContext`, `addBreadcrumb`) bellek içi kuyrukta tutulup SDK hazır olunca iletilir.
- `src/App.tsx`: `AppLayout`, `OsgbAccessGate`, `FeatureAccessGate`, `CookieConsent`, `SentryRuntimeContext`, `SupabaseServiceStatusOverlay` lazy-load ile giriş yolundan çıkarıldı.
- `vite.config.ts`: Fonksiyonel `manualChunks(id)` ile `commonjsHelpers`, `vite/preload-helper` ve `clsx`/`tailwind-merge`/`cva` `react-vendor`'a sabitlendi; böylece `charts-vendor` (`374 KB`), `pdf-export-vendor` (`603 KB`), `sentry-vendor` (`436 KB`), `pdfjs-vendor`, `fabric-vendor` ve `office-vendor` başlangıç paketine sızmadan izole edildi. `lucide-react` tek `icons-vendor` (`58.5 KB` raw / `16.9 KB` gz) chunk'ında tutularak 140 küçük ikon waterfall'ı önlendi.
- `index.html`: Inter font ağırlıkları `300;400;500;600;700;800` → `400;500;600;700` indirildi (enforcing CSP uyumlu).

### Veritabanı, Cache & API (Faz 3.3 – 3.4)
- **SQL Öneri Paketi (`docs/performance/FAZ3_DATABASE_RECOMMENDATIONS.sql`):** Canlı `pg_stat_statements` + `pg_indexes` analiziyle 8 yüksek etkili indeks (`profiles` ve `organization_subscriptions` trial partial indeksleri, `notifications` okunmamış partial indeksi, `company_documents`, `certificate_jobs` aktif kuyruk, `risk_assessments` aktif firma listesi, `risk_items` sıralı puan) ve `notifications` 533 MB şişme bakım rehberi hazırlandı.
- **Tenant-İzole Cache (`src/lib/queryClient.ts`, `src/lib/billing.ts`, `src/contexts/AuthContext.tsx`):** `billingOverviewCache` artık `userId` kapsamlı, `billingCatalogCache` 10 dk TTL'li; logout veya kullanıcı değişiminde `clearAllClientCaches()` React Query, billing, OSGB query, notifications ve `pageSessionCache` katmanlarını atomik olarak temizler. `registerCacheClearer` deseni sayesinde lazy modüller başlangıç paketine geri çekilmez.

### Bellek, Render & Mobil Web (Faz 3.5 – 3.8)
- `src/contexts/AuthContext.tsx`: `signOut`, `refreshProfile` ve `AuthContext.Provider` değeri `useCallback`/`useMemo` ile sabitlendi.
- `src/components/SentryRuntimeContext.tsx`: `!sentryEnabled` iken `resize` dinleyicisi bağlanmaz; aktifken 300 ms debounce + `{ passive: true }` uygulanır.
- `src/hooks/useNotifications.ts`: `select("*")` yerine açık 16 kolon seçimi ve son dinleyici ayrıldığında `supabase.removeChannel` temizliği.
- `src/components/isg-bot/ComplianceReport.tsx`: CSV indirme sonrası `URL.revokeObjectURL(url)` sızıntı düzeltmesi.
- `src/pages/{CompanyManager,EvacuationHistory,BulkCAPA,Inspections,Reports}.tsx` + `src/styles/corporate.css`: `loading="lazy" decoding="async"`, `prefers-reduced-motion: reduce` ve `overscroll-behavior-x: contain`.
