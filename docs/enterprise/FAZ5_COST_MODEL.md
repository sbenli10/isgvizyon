# FAZ 5.6 — Infrastructure & AI Cost Optimization Model

- **Tarih:** 2026-12-29
- **Uyarı:** Aşağıdaki rakamlar resmi liste fiyatları (2025–2026) ve açık trafik varsayımlarına dayalı **tahmini modellemedir**; gerçek fatura tutarı veya gelir garantisi değildir. Yeni ücretli servis oluşturulmamıştır.

---

## 1. Birim Fiyat Varsayımları (Resmi Kaynaklar)

| Kalem | Plan / Birim Fiyat | Not |
|---|---|---|
| **Vercel** | Pro: **$20/ay** (1 deploying seat, 1 TB Fast Data Transfer, 10M CDN isteği dahil) | Ticari kullanım için Hobby ($0) uygun değildir |
| **Supabase Base** | Pro: **$25/ay** (8 GB DB, 100 GB Storage, 250 GB Egress, 100K MAU, 2M Edge çağrısı, $10 compute kredisi Micro'yu karşılar) | Ek DB: $0,125/GB · Ek Storage: $0,0213/GB · Ek Egress: $0,09/GB (cached $0,03/GB) · Ek Edge: $2/1M |
| **Supabase Compute** | Micro ~$10 (dahil) · Small ~$15 (+$5) · Medium ~$60 (+$50) · Large ~$110 (+$100) · XL/2XL ~$210–$410/ay | 5.000+ kullanıcıda Dedicated CPU + Read Replica gerekir |
| **Gemini API (Flash sınıfı)** | Baz model (Gemini 2.5 Flash): **~$0,30 / 1M input**, **~$2,50 / 1M output** (yeni nesil Flash varyantlarında $0,75–$1,50 in / $3,75–$7,50 out bandı) | Varsayım: ortalama çağrı ~3.000 input + 1.000 output token ≈ **$0,0034 – $0,0098 / çağrı** (görsel analizlerde ~2x) |
| **E-posta (Resend / SMTP)** | $0 (3K/ay free) → **$20/ay** (50K/ay) → $90/ay | Kullanım hacmine göre kademeli |
| **Sentry** | Developer $0 (5K error/ay) → Team **$26/ay** | `tracesSampleRate: 0.1`, replays kapalı (maliyet optimize) |
| **Domain & DNS** | **~$1,50/ay** (~$15–$20/yıl `.com`) | Sabit |

---

## 2. Ölçek Bazlı Aylık Tahmini Altyapı + AI Maliyet Modeli (USD)

> **Varsayımlar:** Ücretli dönüşüm oranı = %20 kayıtlı kullanıcı; aktif ücretli kullanıcı başına ortalama **25 AI çağrısı/ay** (ortalama $0,005/çağrı = $0,125/ücretli kullanıcı/ay); toplam kayıtlı kullanıcı başına ~30 MB/ay kümülatif Storage büyümesi (yıllık).

| Kayıtlı Kullanıcı | Ücretli Müşteri (%20) | Vercel | Supabase (Plan+Compute+Overage) | AI (Gemini) | E-posta + Sentry + Domain | **Toplam Aylık Tahmini Maliyet** | Kayıtlı Kullanıcı Başı | Ücretli Müşteri Başı | Plan Yükseltme Eşiği |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **100** | 20 | $20 | $25 (Pro Micro) | $3–$8 | $2 | **$50 – $55 / ay** | $0,53 | $2,63 | Vercel Pro + Supabase Pro (Micro) yeterli |
| **1.000** | 200 | $20 | $45–$85 (Pro Small/Medium) | $25–$75 | $22 | **$112 – $202 / ay** | $0,16 | $0,79 | Compute → Small/Medium + Faz 3 indeksleri |
| **5.000** | 1.000 | $40 | $140–$240 (Pro Medium/Large + Storage/Egress) | $125–$350 | $48 | **$353 – $678 / ay** | $0,10 | $0,52 | Dedicated Large Compute + Supavisor zorunlu |
| **10.000** | 2.000 | $60 | $320–$550 (Large/XL + Replica + Egress) | $250–$700 | $75 | **$705 – $1.385 / ay** | $0,10 | $0,52 | Read Replica + Storage arşiv politikası |
| **50.000** | 10.000 | $150 | $1.400–$2.600 (Team + 2XL/4XL + Replicas + Egress) | $1.250–$3.500 | $220 | **$3.020 – $6.470 / ay** | $0,09 | $0,47 | Ayrı worker + Redis cache + AI prompt/cache optimizasyonu |

---

## 3. Ticari Formüller ve Örnek Birim Ekonomisi

### Formüller
- **MRR (Aylık Tekrarlayan Gelir):** `MRR = Σ (Plan_Müşteri_Sayısı_i × Plan_Aylık_Net_Fiyatı_i)`
- **ARR (Yıllık Tekrarlayan Gelir):** `ARR = MRR × 12`
- **Ödeme Komisyonu (Tahmini):** `Ödeme_Gideri ≈ MRR × %3,0` (TR sanal POS + abonelik modülü)
- **Brüt Marj (%):** `Brüt_Marj = (MRR − Altyapı_Gideri − AI_Gideri − Ödeme_Gideri) / MRR × 100`
- **Başa Baş Müşteri Sayısı:** `Başabaş_Müşteri = Sabit_Aylık_Altyapı / (ARPU − Müşteri_Başı_Değişken_AI_ve_Ödeme_Maliyeti)`

### Örnek Hesap (Mevcut Canlı Plan Fiyatlarıyla — 1 USD ≈ 36–40 TRY Varsayımı)
- Canlı katalog fiyatları: `premium = 200 TRY/ay` (~$5,0–$5,5), `osgb = 350 TRY/ay` (~$8,75–$9,7), `expert = 499,99 TRY/ay` (~$12,5–$13,9).
- **Örnek Ağırlıklı ARPU:** ~`300 TRY/ay` (~$7,50/ay); değişken maliyet (AI ~$0,15 + ödeme %3 ~$0,23) ≈ `$0,38/müşteri`.
- **100 Kullanıcı / Başlangıç Sabit Gideri (~$47/ay):** Başa baş için yaklaşık **7 ücretli müşteri** (`$47 / ($7,50 − $0,38) ≈ 6,6`) yeterlidir.
- **1.000 Kullanıcı / 200 Ücretli Müşteri Senaryosu:** Örnek `MRR ≈ $1.500/ay` (`60.000 TRY`), `ARR ≈ $18.000/yıl`, altyapı+AI+ödeme ≈ `$200–$250/ay` → **Tahmini Brüt Marj > %80** (atomik AI kota sınırları korunduğu sürece AI maliyeti kontrollüdür).

### Maliyet Optimizasyon Kaldıraçları
1. `notifications` 533 MB şişme bakımı + TOAST/base64 → Storage taşınması (DB disk artışını ve RAM baskısını doğrudan düşürür).
2. `ai_quota_reservations` ile atomik kota + idempotency (çift Gemini çağrısını ve suistimali engeller — **canlıda aktif**).
3. `certificate-files` (728,9 MB) ve `reports` (194,9 MB) için saklama/arşiv yaşam döngüsü politikası (süresiz büyüme önlenir).
4. Kısa metinli sınıflandırma/özet çağrılarında düşük maliyetli Flash modeli kullanımı; yüksek çözünürlüklü görsellerde istemci tarafı sıkıştırma (`browser-image-compression`, aktif).
