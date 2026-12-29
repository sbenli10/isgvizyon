# FAZ 5.9 — CI/CD, Release & Rollback Checklist

- **Tarih:** 2026-12-29
- **Workflow'lar:** `.github/workflows/ci.yml` (`verify`) · `.github/workflows/dependency-security.yml` (`security-audit`) · Vercel Git Entegrasyonu (Preview + Production)

---

## 1. Faz 5.9 CI/CD İyileştirmeleri

1. **Mükerrer `tsc` Kaldırıldı (`.github/workflows/ci.yml`):** `npm run typecheck` zaten hem `tsconfig.app.json` hem `tsconfig.node.json` derlemesini yaptığı için iki tekrarlı `npx tsc` adımı kaldırıldı; kurulum `npm ci --ignore-scripts` ile tedarik zinciri güvenliğine hizalandı.
2. **Aşamalı Kalite ve Performans Bütçesi Kapısı (`scripts/ci-quality-guard.mjs`):**
   - `verify` iş akışında `npm run build` sonrası `< 2 sn` içinde çalışır ve mevcut teknik borcu gizlemeden gerilemeyi engeller:
     - `src/` içinde **0 circular dependency**
     - `src/` içinde **0 `catch (err: any)` regresyonu**
     - `src/` içinde **0 hardcoded secret deseni** (`sb_secret_`, `sk_live_`, `AIzaSy`, private key)
     - **Initial JS performans bütçesi:** `<= 680 KB` raw (Faz 4/5 seviyesi `~625 KB`)
3. **Mevcut Güvenlik Kapıları Korundu:** `dependency-security.yml` içindeki `npm ci --ignore-scripts`, `npm audit --omit=dev --audit-level=high`, `typecheck`, `test`, `build` ve haftalık cron taraması aynen korundu.

---

## 2. Production Release Checklist

- [ ] Tüm değişiklikler ayrı özellik/düzeltme dalında, `origin/main` güncel tabanı üzerinde geliştirildi
- [ ] `npm run typecheck` → **0 hata**
- [ ] `npm run test` → **tüm aktif testler PASS** (atlanan canlı entegrasyon testleri ayrı not edilir)
- [ ] `npm run build` → **PASS**
- [ ] `node scripts/ci-quality-guard.mjs` → **PASS** (0 cycle, 0 catch-any, 0 secret, Initial JS ≤ 680 KB)
- [ ] `npm audit --omit=dev` → **0 high/critical açık**
- [ ] Edge Function değiştiyse: ilgili fonksiyonlarda `deno check` + `supabase/config.toml` `verify_jwt` kontrolü + gruplu deploy + anonim erişim reddi smoke testi
- [ ] Migration içeriyorsa: öncesinde doğrulanmış DB yedeği + izole test + geri dönüş planı
- [ ] GitHub PR üzerinde `verify`, (tetiklendiyse) `security-audit` ve **Vercel Preview** kontrolleri **PASS**
- [ ] Vercel Preview üzerinde temel akış duman testi (Login, Dashboard, SafetyLibrary, console/CSP hatası yok)
- [ ] `main` dalına squash merge (asla doğrudan push veya force push yok)
- [ ] Production canlı doğrulama: `curl.exe --connect-timeout 8 --max-time 15 -sI https://www.isgvizyon.com` → `200 OK`, CSP + HSTS aktif, Sentry ilk 15 dk hata artışı yok

---

## 3. Rollback Checklist

1. **Frontend (Vercel — < 5 dk):** Vercel Dashboard → önceki sağlam Production Deployment → **Promote to Production**; ardından Git'te `git revert <merge-sha>` ile düzeltme PR'ı aç.
2. **Edge Function (< 15 dk):** Önceki sağlam commit'ten ilgili `supabase/functions/<name>` dosyasını geri çekip `supabase functions deploy <name> --project-ref elmdzekyyoepdrpnfppn` çalıştır; güvenlik açığını yeniden açma!
3. **Veritabanı Migration:** Asla güvenlik/RLS politikalarını zayıflatan geri alma yapma; ileri yönlü düzeltme migration'ı veya doğrulanmış yedekten izole doğrulamalı geri yükleme uygula (`DISASTER_RECOVERY_RUNBOOK.md`).
