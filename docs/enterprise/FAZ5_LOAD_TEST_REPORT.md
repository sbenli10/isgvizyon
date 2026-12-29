# FAZ 5.2 — Load Testing & Scalability Report

- **Tarih:** 2026-12-29
- **Yük Testi Aracı:** Sıfır dış bağımlılıklı, yeniden kullanılabilir Node.js 22 native harness — `scripts/load-test/run-load-test.mjs` + `scripts/load-test/isolated-mock-server.mjs`
- **Güvenlik Koruması:** Runner, `isgvizyon.com`, `www.isgvizyon.com`, `elmdzekyyoepdrpnfppn.supabase.co`, `generativelanguage.googleapis.com`, `api.stripe.com` ve `*.vercel.app` hedeflerine karşı **fail-closed bloklama** uygular (birim testle doğrulandı).

---

## 1. Kapsanan 10 Senaryo

1. `auth_session` (`GET /auth/v1/user`, ağırlık %10)
2. `dashboard` (`GET /rest/v1/rpc/get_dashboard_summary`, %15)
3. `companies_list` (`GET /rest/v1/companies?...&limit=25`, %14)
4. `employees_list` (`GET /rest/v1/employees?...&limit=25`, %14)
5. `risk_assessment` (`GET /rest/v1/risk_assessments?...&limit=20`, %10)
6. `notifications` (`GET /rest/v1/notifications?...&limit=20`, %12)
7. `safety_library` (`GET /rest/v1/library_items?...&limit=25`, %8)
8. `certificates_status` (`GET /functions/v1/certificates-status?...`, %7)
9. `osgb_overview` (`GET /rest/v1/osgb_companies?...&limit=25`, %6)
10. `ai_quota_idempotency` (`POST /functions/v1/analyze-hazard` + `x-idempotency-key`, `dryRun: true`, %4)

---

## 2. İzole Loopback Harness Doğrulama Sonuçları (`--mock`)

> **KRİTİK UYARI:** Aşağıdaki ölçümler yerel `127.0.0.1` mock sunucusuna karşı koşularak **yük testi runner'ının doğruluğunu, eşzamanlılık yönetimini ve metrik üretimini** doğrulamaktadır. **Gerçek Supabase PostgreSQL / PostgREST / Edge Function kapasitesi olarak YORUMLANMAMALIDIR.** Yerel ortamda Docker/izole Supabase kurulu olmadığı ve canlı prod sistemine yük testi yasak olduğu için gerçek PostgreSQL yük testi henüz çalıştırılmamıştır.

| Eşzamanlı VU | Süre (sn) | Toplam İstek | RPS | Hata (%) | Timeout | P50 (ms) | P95 (ms) | P99 (ms) | Runner CPU (ms) | Runner RSS / Heap |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **10** | 2,01 | 1.480 | 737,84 | 0,00% | 0 | 14,96 | 17,21 | 35,96 | 1.703 | 86,1 / 33,3 MB |
| **25** | 2,00 | 5.195 | 2.593,60 | 0,00% | 0 | 8,24 | 16,35 | 22,47 | 2.578 | 120,2 / 33,7 MB |
| **50** | 2,01 | 7.625 | 3.793,57 | 0,00% | 0 | 12,03 | 19,33 | 38,56 | 2.251 | 143,8 / 41,3 MB |
| **100** | 2,01 | 7.829 | 3.899,15 | 0,00% | 0 | 24,97 | 31,78 | 43,28 | 2.609 | 152,4 / 47,9 MB |

---

## 3. Gerçek İzole Staging / Lokal Supabase Yük Testi Prosedürü

Dedicated staging veya yerel Docker Supabase (`supabase start` → `http://127.0.0.1:54321`) hazır olduğunda aşağıdaki komutla **10 / 25 / 50 / 100 / 250 VU** gerçek PostgreSQL testi çalıştırılabilir (AI çağrıları mock/dryRun modunda tutularak sıfır Gemini maliyeti ile):

```bash
LOAD_TEST_ANON_KEY="<local-anon-key>" \
LOAD_TEST_JWT="<synthetic-test-user-jwt>" \
node scripts/load-test/run-load-test.mjs \
  --target http://127.0.0.1:54321 \
  --levels 10,25,50,100,250 \
  --duration 30
```

### Beklenen Gerçek PostgreSQL Darboğazları (Micro Compute — 60 Bağlantı)
1. **Doğrudan bağlantı limiti (`max_connections=60`):** 50+ VU seviyesinde Supavisor transaction pooling olmadan bağlantı kuyruğu oluşur.
2. **Faz 3 8 indeks uygulanmadan önce:** `notifications`, `companies`, `employees`, `risk_assessments` üzerinde yüksek eşzamanlılıkta sequential scan CPU artışı beklenir.
3. **`notifications` tablosu 533 MB şişme:** Buffer cache (`shared_buffers=224 MB`) baskısı altında P95/P99 gecikmesi yükselir.
4. **Sertifika & PDF üretimi:** `certificate_jobs` üzerinde eşzamanlı 5+ işlem paralel çalışan worker'larda bellek/timeout darboğazı üretebilir.
