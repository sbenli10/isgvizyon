# Edge Function Güvenlik Envanteri

Bu envanterin makine tarafından okunan kaynağı `supabase/functions/security-manifest.json` dosyasıdır. `src/test/edgeFunctionSecurityContracts.test.ts`, yeni bir fonksiyon eklendiğinde sınıflandırılmadan veya doğru koruma eklenmeden testin geçmesini engeller.

## Sınıflar

| Sınıf | Fonksiyonlar | Doğrulama |
| --- | --- | --- |
| Kullanıcı | analyze-blueprint, analyze-document-obligations, analyze-hazard, analyze-image, billing-checkout, billing-portal, billing-start-trial, bulk-capa-analyze, certificates-create, certificates-download, certificates-download-item, certificates-generate, certificates-status, compliance-check, evacuation-ai, extract-pdf-ocr, generate-adep-analysis, generate-agenda, isgkatip-sync, myk-sync, nace-query, nace-risk-analyze, risk-library-generate, send-report-email, training-questions-generate, upload-equipment-excel, work-instruction-generate | Gateway JWT ve fonksiyon içinde `auth.getUser()` |
| Cron / internal | certificates-worker, generate-notifications, osgb-daily-batch | Zorunlu `x-cron-secret`, SHA-256 tabanlı zaman sabitli karşılaştırma |
| Webhook | billing-webhook | Stripe `stripe-signature` doğrulaması ve event idempotency |
| Public | certificates-verify, osgb-client-portal-upload | Dar amaçlı token/kod, içerik sınırı ve IP parmak izi rate limit |
| Hibrit | osgb-automation-batch | Manuel çağrıda kullanıcı ve organizasyon rolü; cron çağrısında zorunlu secret |

## Ortak Kurallar

- Kullanıcı fonksiyonları istemciden gelen `user_id` değerini yetki kaynağı olarak kullanmaz; kimlik doğrulanmış kullanıcıdan türetilir.
- Organizasyon erişimi `organization_members.status = 'active'` ve eski profil üyeliğiyle doğrulanır. İstenen organizasyon bu kümede değilse `403 cross_organization_access` döner.
- Servis rolü RLS'yi atladığı için sertifika, firma ve ADEP kaynaklarında sahiplik fonksiyon içinde ayrıca doğrulanır.
- AI uçları `consumeFeatureOrRespond` çağrısıyla plan erişimi ve kullanım sayacını iş başlamadan kontrol eder.
- JSON, multipart ve görsel isteklerinde byte, MIME, adet ve hız sınırları vardır.
- Rate-limit sayaçları istemci rollerine kapalıdır ve aktör anahtarı SHA-256 ile saklanır.

## Gerekli Secret'lar

```text
OSGB_BATCH_SECRET
NOTIFICATION_CRON_SECRET
CERTIFICATE_WORKER_SECRET
STRIPE_WEBHOOK_SECRET
```

Her secret en az 32 rastgele byte olmalıdır. `SUPABASE_SERVICE_ROLE_KEY` hiçbir zaman tarayıcıya veya `VITE_*` değişkenine yazılmamalıdır.

## Dağıtım Sırası

1. `supabase db push` ile rate-limit migration'ını uygulayın.
2. Secret'ları `supabase secrets set` ile tanımlayın.
3. Fonksiyonları deploy edin.
4. `npm run test:edge-security` çalıştırın.
5. Test projesinde `supabase/tests/edge_function_security_checks.sql` dosyasını çalıştırın.

CI, canlı secret olmadan `src/test/edgeFunctionSecurityContracts.test.ts` ve `src/test/edgeFunctionHardening.test.ts` dosyalarını çalıştırır. Canlı entegrasyon kurulumu `docs/SECURITY_TEST_SETUP.md` içindedir.

Canlı/test Edge Function entegrasyon testi için aşağıdaki değişkenleri yalnızca terminal oturumunda tanımlayın ve `npm run test:edge-security:integration` çalıştırın:

```text
EDGE_SECURITY_TEST_URL=https://PROJECT_REF.supabase.co/functions/v1
EDGE_SECURITY_TEST_ANON_KEY=...
EDGE_SECURITY_TEST_USER_TOKEN=...
EDGE_SECURITY_TEST_FOREIGN_ORG_ID=...
```

İlk iki değer anonim erişim testlerini, son iki değer farklı organizasyona erişim testini etkinleştirir. Kullanıcı token'ı ve anahtarlar repoya kaydedilmez.
