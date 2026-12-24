# Güvenlik testleri

Bu belge Phase 2.2 içindir. Kaynak koda secret, parola, erişim anahtarı veya canlı token yazılmaz.

## CI'da şu anda çalışan testler

`npm test` canlı Supabase kimlik bilgisi olmadan şunları çalıştırır:

- `src/test/edgeFunctionSecurityContracts.test.ts`
- `src/test/edgeFunctionHardening.test.ts`
- `src/test/tenantIsolationContracts.test.ts`
- `src/test/cspAndIpify.test.ts`
- `src/test/certificateStoragePath.test.ts`

Bu testler fonksiyon sınıflandırmasını, JWT/cron/webhook korumasını, CORS bağını, CSP direktiflerini ve Phase 2.2 migration sözleşmesini doğrular.

## Neden 28 test atlanıyor?

`src/test/edgeFunctionSecurityIntegration.test.ts` içindeki 27 kullanıcı fonksiyonu için anonim istek testi ve 1 çapraz organizasyon testi canlı Edge Function adresine ihtiyaç duyar.

Atlama koşulu:

- `EDGE_SECURITY_TEST_URL` yoksa veya
- `EDGE_SECURITY_TEST_ANON_KEY` yoksa

27 anonim test atlanır.

Ek olarak `EDGE_SECURITY_TEST_USER_TOKEN` veya `EDGE_SECURITY_TEST_FOREIGN_ORG_ID` yoksa çapraz organizasyon testi atlanır.

Bu 28 test başarısız değildir; canlı ortam değişkeni olmadığı için skip edilir. Skip edilen testler geçmiş sayılmaz.

## Sahibinden gereken değerler

Yalnızca terminal oturumunda tanımlayın:

```text
EDGE_SECURITY_TEST_URL=https://PROJECT_REF.supabase.co/functions/v1
EDGE_SECURITY_TEST_ANON_KEY=<staging anon key>
EDGE_SECURITY_TEST_USER_TOKEN=<User A access token>
EDGE_SECURITY_TEST_FOREIGN_ORG_ID=<User B organization id>
```

Gerekli hesaplar:

1. Staging projesi. Production kullanmayın.
2. User A: organizasyon A'nın aktif üyesi. Token bu kullanıcıdan alınır.
3. User B: organizasyon B'nin aktif üyesi. Yalnızca organizasyon kimliği gerekir.
4. Staging'de ilgili Edge Function'lar deploy edilmiş olmalıdır.

Şablon: `.env.security.example`

## Çalıştırma

```bash
npm run test:edge-security
npm test
EDGE_SECURITY_TEST_URL=... EDGE_SECURITY_TEST_ANON_KEY=... npm run test:edge-security:integration
```

Çapraz organizasyon testi için diğer iki değişkeni de ekleyin.

## Canlı veritabanı

`supabase/migrations/20261223190000_phase22_tenant_isolation.sql` dosyasını sahip onayı olmadan canlıya uygulamayın.

CSP gerekçesi: `docs/CSP_HARDENING.md`.
