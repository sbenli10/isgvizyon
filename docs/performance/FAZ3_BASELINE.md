# Faz 3.1 — Performance Baseline Raporu

**Tarih:** 2026-12-28  
**Referans Commit (`origin/main`):** `614d0c8`  
**Çalışma Dalı:** `performance/faz-3-optimization`  
**Canlı Production URL:** `https://www.isgvizyon.com/`  
**Supabase Proje ID:** `elmdzekyyoepdrpnfppn`

---

## 1. Frontend Bundle & Asset Baseline (Laboratuvar — `dist/` Üzerinden Ölçüldü)

Ölçüm aracı: Node.js `zlib` (`gzip` seviye 9 ve `brotli`), temiz `614d0c8` production build çıktısı.

### 1.1 İlk Yükleme (Initial Entry — `dist/index.html`)

| Dosya | Raw | Gzip | Brotli | Not |
|---|---:|---:|---:|---|
| `index-I4Gysvuf.js` | 413.62 KB | 126.30 KB | 106.41 KB | `@sentry/react` (122 referans), uygulama giriş kodu, eager `AppLayout`/`AppSidebar` |
| `ui-vendor-C9YvdBDh.js` | 327.52 KB | 103.33 KB | 89.20 KB | `lucide-react` + 11 `@radix-ui/*` + içine çekilen `react-dom` |
| `supabase-vendor-BUHoX0Dn.js` | 164.61 KB | 43.42 KB | 37.03 KB | `@supabase/supabase-js` |
| `utils-vendor-Ub0qvRQj.js` | 44.84 KB | 14.12 KB | 12.51 KB | `date-fns`, `clsx`, `tailwind-merge`, `cva` |
| `react-vendor-DNLSupjL.js` | 38.50 KB | 13.86 KB | 12.49 KB | `react`, `react-router-dom` |
| **Initial JS Toplamı** | **989.08 KB** | **301.02 KB** | **257.63 KB** | **5 eager JS dosyası** |
| `index-uH2Ugqcw.css` | 455.60 KB | 57.39 KB | 42.31 KB | Tek global CSS dosyası |

### 1.2 Toplam Production Çıktısı (`dist/assets/`)

- **Toplam dosya sayısı:** 188 (`185` JS/MJS, `1` CSS, `2` statik büyük PNG)
- **Tüm JS/MJS toplamı:** `11,018.43 KB` raw | `3,120.39 KB` gzip | `2,483.11 KB` brotli
- **Tüm CSS toplamı:** `455.60 KB` raw | `57.39 KB` gzip | `42.31 KB` brotli
- **Tüm Asset toplamı:** `13,864.80 KB` raw | `5,307.60 KB` gzip | `4,494.14 KB` brotli

### 1.3 En Büyük 15 Chunk / Asset

| # | Dosya | Raw | Gzip | Brotli | Kategori |
|---:|---|---:|---:|---:|---|
| 1 | `risk-process-flow.png` | 1,550.55 KB | 1,303.82 KB | 1,145.09 KB | Statik rehber görseli (lazy route) |
| 2 | `pdf.worker.min-wgc6bjNh.mjs` | 1,053.33 KB | 291.08 KB | 233.06 KB | `pdfjs-dist` worker (lazy) |
| 3 | `fonts-D7RcqL7E.js` | 896.21 KB | 405.70 KB | 168.23 KB | PDF Türkçe gömülü fontlar (lazy) |
| 4 | `fine-kinney-reference.png` | 840.22 KB | 826.01 KB | 823.63 KB | Statik rehber görseli (lazy route) |
| 5 | `naceDatabase-BtquQwLd.js` | 800.17 KB | 109.54 KB | 87.91 KB | NACE veri seti (lazy) |
| 6 | `RiskAssessmentWizard-D4tpfUMO.js` | 465.89 KB | 74.98 KB | 62.61 KB | Route chunk (lazy) |
| 7 | `index-uH2Ugqcw.css` | 455.60 KB | 57.39 KB | 42.31 KB | Initial CSS (eager) |
| 8 | `index-I4Gysvuf.js` | 413.62 KB | 126.30 KB | 106.41 KB | Initial entry JS (eager) |
| 9 | `dist-Duzg0ZW7.js` | 396.86 KB | 115.91 KB | 98.68 KB | `docx` (lazy) |
| 10 | `pdfjs-vendor-BQesr5Vl.js` | 393.68 KB | 115.97 KB | 96.95 KB | `pdfjs-dist` (lazy) |
| 11 | `jspdf.es.min-CnoMN9bU.js` | 376.85 KB | 123.05 KB | 103.76 KB | `jspdf` (lazy) |
| 12 | `charts-vendor-BMcyWGkR.js` | 373.67 KB | 102.27 KB | 84.39 KB | `recharts` + `d3-*` (lazy) |
| 13 | `EvacuationEditor-D0BhGp0F.js` | 356.94 KB | 110.01 KB | 93.33 KB | Tahliye editörü + `fabric` (lazy) |
| 14 | `ui-vendor-C9YvdBDh.js` | 327.52 KB | 103.33 KB | 89.20 KB | Initial UI vendor (eager) |
| 15 | `index-Ck0oJgun.js` | 311.87 KB | 74.46 KB | 59.55 KB | `fabric` çekirdek (lazy) |

### 1.4 Render-Blocking & Ağ Metrikleri

- **Canlı TTFB (`https://www.isgvizyon.com/`, `curl.exe` 3 örnek — sentetik ağ ölçümü):**
  - Run 1: `TTFB = 280.7 ms`, `total = 280.8 ms`, `2375 bytes`, `HTTP 200`
  - Run 2: `TTFB = 285.9 ms`, `total = 288.0 ms`, `2375 bytes`, `HTTP 200`
  - Run 3: `TTFB = 270.8 ms`, `total = 270.9 ms`, `2375 bytes`, `HTTP 200`
  - **Ortalama TTFB:** `279.1 ms`
- **Render-blocking kaynaklar (`index.html`):**
  - Google Fonts CSS (`Inter` 6 ağırlık: `300;400;500;600;700;800`) senkron `<link rel="stylesheet">` olarak yükleniyor.
  - `index-uH2Ugqcw.css` (`455.60 KB` raw / `57.39 KB` gz).
- **LCP / FCP / CLS / INP / TBT (Ölçüm Sınırları):**
  - Bu ortamda Lighthouse CLI / yerel headless Chrome kurulu değildir (`Get-Command lighthouse,chrome,msedge` boş döndü); ayrıca gerçek kullanıcı RUM (CrUX) verisi toplanmamaktadır. Bu nedenle LCP, FCP, CLS, INP ve TBT için tahmini sayı **yazılmamıştır**.

---

## 2. Backend / PostgreSQL Baseline (Canlı `elmdzekyyoepdrpnfppn` — Salt Okunur MCP)

### 2.1 `extensions.pg_stat_statements` — En Yüksek Maliyetli Uygulama Sorguları

| Sorgu / RPC | Çağrı | Toplam Süre | Ortalama | Not |
|---|---:|---:|---:|---|
| `SELECT generate_all_notifications()` | 478 | 631,533.73 ms | **1,321.20 ms** | Cron (günlük + 6 saatlik) |
| `select public.expire_personal_trial_profiles()` | 4,565 | 589,058.33 ms | **129.04 ms** | Her 30 dk (`profiles` 4.574 seq_scan) |
| `select public.expire_trial_subscriptions()` | 4,565 | 277,381.06 ms | **60.76 ms** | Her 30 dk (`organization_subscriptions` 8.677 seq_scan) |
| `public.get_my_billing_overview()` (PostgREST RPC) | 1,961 | 94,055.32 ms | **47.96 ms** | İstemciden sık çağrılıyor (cache/dedup adayı) |
| `storage.search(...)` | 40 | 13,183.00 ms | **329.58 ms** | Storage listeleme |
| `public.reconcile_stale_ai_quota_reservations($1, $2)` | 132 | 11,939.20 ms | **90.45 ms** | Yeni cron (`jobid=8`) |

### 2.2 `pg_cron` Durumu (6/6 Aktif & Başarılı)

| `jobid` | Görev Adı | Zamanlama | Durum | Son Çalışma |
|---:|---|---|---|---|
| 1 | `cleanup-old-sessions` | `0 3 * * *` | `succeeded` | `2026-12-28 03:00:00Z` |
| 2 | `generate-daily-notifications` | `0 9 * * *` | `succeeded` | `2026-12-28 09:00:00Z` |
| 3 | `generate-notifications-6h` | `0 */6 * * *` | `succeeded` | `2026-12-28 18:00:00Z` |
| 6 | `expire-premium-trials` | `*/30 * * * *` | `succeeded` | `2026-12-28 18:00:00Z` |
| 7 | `expire-personal-trial-profiles` | `*/30 * * * *` | `succeeded` | `2026-12-28 18:00:00Z` |
| **8** | **`reconcile-stale-ai-quota-reservations`** | **`*/10 * * * *`** | **`succeeded` (19.5 ms)** | **`2026-12-28 18:20:00Z`** |

### 2.3 Tablo Boyutları, Şişme (Bloat) ve Sequential Scan Yoğunluğu

| Tablo | Canlı Satır | Toplam Boyut | `seq_scan` | `idx_scan` | Bulgu |
|---|---:|---:|---:|---:|---|
| `notifications` | 9,322 | **533 MB** | 26 | 2,383,094 | Geçmiş 717K silme sonrası fiziksel disk şişmesi (`idx_notifications_user_created_at` tek başına 56 MB, `idx_scan=0`) |
| `inspections` | 1 | **44 MB** | 482 | 1,446 | Büyük TOAST payload |
| `bulk_capa_sessions` | 7 | **31 MB** | — | — | Büyük JSON/base64 TOAST payload |
| `bulk_capa_entries` | 12 | **29 MB** | — | — | Büyük JSON/base64 TOAST payload |
| `osgb_field_notification_events` | 0 | — | **3,298,396** | — | `notification_id` FK indeksi eksik → her notification delete'te full scan |
| `incident_notification_events` | 0 | — | **3,298,395** | — | `notification_id` FK indeksi eksik |
| `capa_notification_events` | 0 | — | **3,298,395** | — | `notification_id` FK indeksi eksik |
| `osgb_personnel` | 0 | 144 KB | **470,980** | 0 | `organization_id` / `user_id` indeksi kullanılmıyor |
| `osgb_assignments` | 0 | 208 KB | **20,851** | 59,124 | `organization_id` / `personnel_id` / `user_id` FK indeksi eksik |
| `organization_subscriptions` | 0 | 112 KB | **8,677** | 0 | `status = 'trialing'` partial index eksik |
| `profiles` | 27 | 192 KB | **4,574** | 1,512,998 | `subscription_status = 'trialing'` partial index eksik |
| `certificate_jobs` | 137 | 112 KB | **1,381** | 5,227 | `(certificate_id, created_at desc)` / `(status)` iyileştirme adayı |
| `company_documents` | 172 | 112 KB | **984** | 33 | `(company_id, expiry_date)` / `(user_id, status)` indeksi eksik |

### 2.4 Foreign Key İndeks Özeti
- `public` şemasında toplam **379** foreign key, **343** indekslenmemiş foreign key mevcut.
- Körlemesine 343 indeks oluşturulmayacak; Faz 3.3'te yalnızca gerçek trafik ve `pg_stat_*` verilerine göre önceliklendirilmiş ~15 yüksek etkili indeks SQL öneri paketine alınacaktır.

---

## 3. Faz 3 Gerçekçi Hedefleri (Baseline'a Göre)

1. **Initial JS Bundle (`dist/index.html`):** `989.08 KB` raw / `301.02 KB` gzip → **hedef %30–45 azalma** (`~550–650 KB` raw / `~170–200 KB` gzip) — `@sentry/react` lazy init, `AppLayout` route-level splitting, `ui-vendor`/`react-vendor` chunk ayrıştırması.
2. **Render-blocking Google Fonts:** 6 ağırlıktan 4 ağırlığa (`400;500;600;700`) indirgeme + non-blocking preload/onload stratejisi.
3. **API / Query Caching:** `get_my_billing_overview()` ve referans/dashboard sorgularında React Query standardizasyonu, deduplication, uygun `staleTime`/`gcTime` ve logout/org değişiminde tam cache temizliği.
4. **PostgreSQL SQL Paketi (Canlıya Uygulanmaz — Yedek Sonrası Hazır):** Yüksek trafikli ~15 composite/partial/FK indeks + `notifications` bakım önerisi.
5. **Büyük Veri & Bellek:** 100 / 1.000 / 10.000 satır sentetik benchmark, Blob URL / canvas / PDF worker cleanup ve targeted render iyileştirmeleri.
