# FAZ 5.1 — Enterprise Infrastructure & Capacity Baseline

- **Tarih:** 2026-12-29
- **Hedef Dal:** `enterprise/faz-5-readiness` (taban: `origin/main` @ `93b910f`, PR #20 birleştirilmiş)
- **Canlı Sistem:** `https://www.isgvizyon.com` (Vercel `fra1`) · Supabase `elmdzekyyoepdrpnfppn` (PostgreSQL 17.6, aarch64 Linux)
- **Referanslar:** `docs/performance/FAZ3_BASELINE.md`, `docs/performance/FAZ3_FINAL_BENCHMARK.md`, `docs/architecture/FAZ4_FINAL_REPORT.md`, `docs/architecture/MOBILE_BACKEND_CONTRACT.md`

---

## 1. Doğrulanmış Canlı Altyapı Fotoğrafı (Salt Okunur Metadata)

### 1.1 Supabase PostgreSQL & Storage
| Bileşen | Ölçülen Canlı Değer | Not / Operasyonel Gözlem |
|---|---|---|
| PostgreSQL Sürümü | **PostgreSQL 17.6** | `shared_buffers = 224 MB`, `work_mem = 2.18 MB`, `effective_cache_size = 384 MB` (Micro sınıfı compute) |
| Veritabanı Toplam Boyutu | **710 MB** (`744.049.811 B`) | Free plan 500 MB sınırının üzerinde (Faz 3'te tespit edilen ~533 MB `notifications` fiziksel şişmesi dahil; bakım ertelenmiş) |
| Connection Limit & Aktif Durum | `max_connections = 60` | Anlık: `active: 1`, `idle: 5`, `unknown: 8` (toplam 14/60). Supavisor pooling yüksek eşzamanlılık için zorunludur |
| Timeout Ayarları | `statement_timeout = 120.000 ms` | `idle_in_transaction_session_timeout = 0 ms` (ileride `30.000 ms` önerilir) |
| Storage Toplam Kullanım | **999,3 MB** (`1.383` nesne, 20 bucket) | En büyükler: `certificate-files` (`728,9 MB` / 1.167 nesne), `reports` (`194,9 MB` / 83), `dof-reports` (`28,4 MB` / 34), `document-analysis-files` (`15,2 MB` / 11). Boş artık bucket: `"certificate-files bucket"` (0 nesne) |
| Toplulaştırılmış Kullanıcı / Org | **27 kullanıcı** (`27` aktif, `1` platform admin), **5 organizasyon** | Tamamı `free` planda (sıfır kişisel veri okunmuştur) |
| `pg_stat_statements` | **Kurulu** (`extensions.pg_stat_statements`) | En maliyetli uygulama sorguları: `generate_all_notifications()` (ort. `1.313 ms`, maks `6.939 ms`), `reminder_candidates_22b` (ort. `364 ms`), `expire_personal_trial_profiles()` (ort. `129 ms`) |
| Realtime Publication (`supabase_realtime`) | **`[]` (0 tablo)** | `notifications` şu an Realtime yayınında değil; istemciler fetch/stale-while-revalidate ile besleniyor |
| `pg_cron` Görevleri | **6/6 aktif ve `succeeded`** | `cleanup-old-sessions` (76 ms), `generate-daily-notifications` (479 ms), `generate-notifications-6h` (518 ms), `expire-premium-trials` (120 ms), `expire-personal-trial-profiles` (248 ms), `reconcile-stale-ai-quota-reservations` (124 ms) |
| Edge Functions | **34 canlı fonksiyon** | 27 `verify_jwt = true`, 7 özel yetkilendirmeli `verify_jwt = false` |
| `certificate_jobs` / `ai_quota_reservations` | `completed: 83`, `draft: 49`, `processing: 5` / `0` kayıt | `5` uzun süren/yarım `processing` sertifika işi izlenmelidir |

### 1.2 Vercel Production
- **Doğrulanan HTTP Başlıkları (`https://www.isgvizyon.com`):** `HTTP/1.1 200 OK`, `X-Vercel-Cache: HIT`, bölge `fra1` (Frankfurt), enforcing CSP, HSTS (`max-age=63072000; includeSubDomains; preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, `Referrer-Policy`.
- **Önbellekleme (`vercel.json`):** `/assets/*` için `public, max-age=31536000, immutable`; `/index.html` için `no-cache, no-store, must-revalidate`.
- **Preview & Rollback:** Her GitHub PR otomatik Vercel Preview üretir; Vercel Dashboard üzerinden önceki immutable deployment'a 1 tıkla (< 60 sn) instant rollback mümkündür.

---

## 2. Resmi Platform Plan Limitleri (2025–2026)

| Platform | Giriş / Hobby | Pro | Team / Ölçek |
|---|---|---|---|
| **Supabase** | $0/ay · 500 MB DB, 1 GB Storage, 5 GB Egress, 50K MAU, 500K Edge çağrısı, yedek yok (7 günde duraklatılır) | **$25/ay** (+ $10 compute kredisi Micro'yu karşılar) · 8 GB DB, 100 GB Storage, 250 GB Egress, 100K MAU, 2M Edge çağrısı, 7 gün günlük yedek | **$599/ay** · 14 gün yedek, SLA; Compute: Small ~$15, Medium ~$60, Large ~$110/ay |
| **Vercel** | $0/ay (ticari kullanım yasak) · 100 GB Fast Data Transfer, 1M CDN isteği | **$20/ay/seat** (+ $20 kullanım kredisi) · 1 TB Fast Data Transfer, 10M CDN isteği | Enterprise özel sözleşme |

---

## 3. Kapasite Modeli (Tahmini Senaryo — Canlı Yük Testi Değildir)

> **Dürüstlük Notu:** Aşağıdaki değerler varsayımsal SaaS trafik profiline (DAU = %25 MAU, eşzamanlı pik = DAU'nun %8'i, aktif kullanıcı başına ~40 MB/yıl belge+sertifika, ~25 AI isteği/ay ücretli kullanıcı) dayanan **kapasite projeksiyonudur**; gerçek sistemin bu ölçekleri kesintisiz desteklediğini doğrulamak için izole staging yük testi gereklidir.

| Kayıtlı Kullanıcı | Tahmini MAU / DAU | Pik Eşzamanlı | Tahmini RPS (Pik) | DB Bağlantı İhtiyacı | Tahmini Storage | Aylık Transfer (CDN+DB) | Aylık AI Çağrısı | Olası Darboğaz & Altyapı Gereksinimi |
|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **100** | 60 / 15 | 2–5 | 1–5 | < 15 (Micro yeterli) | 2–5 GB | 10–25 GB | 500–1.500 | `notifications` bakımı + Faz 3 8 indeks; **Supabase Pro Micro + Vercel Pro** yeterli |
| **1.000** | 500 / 125 | 10–20 | 10–30 | 20–40 (Supavisor şart) | 20–45 GB | 80–200 GB | 5K–15K | Micro RAM/IOPS zorlanır; **Supabase Small/Medium compute** + Faz 3 indeksleri + TOAST→Storage zorunlu |
| **5.000** | 2.500 / 625 | 50–100 | 50–120 | 60–120 (pooled) | 100–220 GB | 350–800 GB | 25K–60K | `max_connections=60` doğrudan aşılır; **Medium/Large compute**, Supavisor Transaction Mode, PDF/sertifika kuyruk worker ölçekleme |
| **10.000** | 5.000 / 1.250 | 100–200 | 100–250 | 120–250 (pooled) | 200–450 GB | 0,8–1,8 TB | 50K–120K | **Large/XL compute** + Read Replica (rapor/dashboard), CDN egress optimizasyonu, Storage yaşam döngüsü/arşivleme |
| **50.000** | 25.000 / 6.250 | 500–1.000 | 500–1.200 | 500+ (pooled + replica) | 1–2,5 TB | 4–9 TB | 250K–600K | **2XL–4XL Dedicated Compute + Read Replicas**, ayrı async worker havuzu (sertifika/AI), harici Redis/KV cache, çoklu bölge CDN |
