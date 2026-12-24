# Phase 2.2b — canlı Security Advisor

Bu dosyadaki SQL canlı veritabanına sahip onayı olmadan uygulanmaz.

## Bildirim şişmesi

Canlı salt okunur ölçüm: 726.573 satır, 558.440.448 bayt. Açık ve terminli 3.127 riskin 3.077'si pasif firmalara aitti. Dört üretici aktif alıcıyı, firma durumunu ve organizasyon kapsamını doğrular. Yeni bir termin veya uyarı kademesi yeni olaydır. Aynı olayın tekrarını benzersiz anahtar engeller. Saha bulgularında sabit kullanıcı yok; denetim sahibi ile uyumsuz kayıtlar atlanır. Cron geçmiş veriyi silmez.

1. Geri yüklenebilir yedek olmadan üretimde çalıştırmayın. Eski üretici tanımlarını ve Storage politikalarını da saklayın. Önce 2.2, ardından 2.2b; SQL'i tek transaction içinde uygulayın. Eski migration'ları topluca göndermeyin.
2. İki organizasyonla portal, dosya ve tekrar testlerini tamamlayın. Yerel eşdeğer: yeni, boş, sadece loopback dinleyen PostgreSQL 17 (pgtest, 54971), pgcrypto ve Node pg sürücüsü ile `node scripts/phase22b-integration.mjs`. Betik yeni bir test veritabanı oluşturur. Gerçek Supabase HTTP/Storage testlerinin yerini tutmaz.
3. Üreticinin ilk çalışması yeni olayları kaydeder. İkinci çalışmada aynı olaylar eklenmemeli. Başarısız olursa eski tanımları geri yükleyin. Yeni Edge kodunda generate-notifications ve sertifika PDF tüketicilerini birlikte güncelleyin.
4. `docs/sql/preview_notification_duplicates.sql` yalnızca doğrulanmış eski gecikmeleri sayar. 704.966 risk ve 12.758 bulgu adayı gözlendi. Bu sayılar sabit değildir. Kullanıcı, termin, içerik, öncelik ve okunma durumu ayrı tutulur. Yalnız gün sayacı farkı göz ardı edilir. Özel olaylar, yaklaşan terminler ve belirsiz alıcılar kapsam dışıdır.
5. `docs/sql/cleanup_notifications_batched.sql`: yalnızca doğrulanmış yedekten sonra tek oturumda önizleyin, 500 satırlık işlemleri ayrı ayrı çalıştırın. Değişen satırlar ve bağlı olaylar atlanır. Normal VACUUM boş alanı yeniden kullanıma açar; fiziksel boyutu tekrar ölçün.

## Anon SECURITY DEFINER

Advisor 47 fonksiyon bildirdi. 45 tanesinden `anon` execute kaldırılır.

Bilinçli istisnalar:

- `authenticate_osgb_company_portal_account`: `/firma-girisi` oturumsuz giriş yapar.
- `get_osgb_client_portal_snapshot`: token ile açılan firma portalı oturumsuzdur.

`get_public_bank_transfer_settings` için `anon` kaldırılır. Tek çağıran `PlatformAdmin` oturumlu kullanıcıdır.

## Authenticated SECURITY DEFINER

Advisor 135 fonksiyon bildirdi. Trigger, cron ve iç yardımcılardan `authenticated` execute kaldırılır. Mobil ve web istemcinin çağırdığı RPC'ler ile RLS yardımcıları `authenticated` olarak kalır; gövdeleri `auth.uid()`, üyelik veya `is_platform_admin()` kontrol eder.

`hard_delete_company`, `purge_inactive_companies` ve `review_manual_payment_request` istemciden çağrılır ve içeride yetki kontrolü vardır. Bu yüzden `authenticated` execute korunur, `anon` kaldırılır.

## Görünümler ve search_path

- `v_plan_feature_access_matrix`, `organization_invitations`, `join_requests`: `security_invoker = true`
- 12 `updated_at` fonksiyonu: `search_path = public, pg_temp`

## RLS açık, politika yok

`edge_function_rate_limits`, olay iç tabloları, portal giriş denemeleri, `v_assessment_id` ve `v_company_id` istemciye kapalıdır. Politika eklemek erişimi genişletir. Bu INFO maddeleri bilinçli olarak kapalı bırakıldı.

## Sızdırılmış parola koruması

Supabase Dashboard → Authentication → Providers / Attack Protection içinde Leaked password protection açılır. Bu bir SQL değişikliği değildir.

## Eski Edge Function'lar

`dispatch-automation-event` ve `generate-questions` bu repoda yoktur. Güncel karşılıklar `osgb-automation-batch` ve `training-questions-generate` içindedir. Canlıdaki eski fonksiyonlar kullanılmıyorsa sahip bunları Dashboard'dan kaldırabilir. Bu PR canlı fonksiyon silmez.

## Storage

Migration canlıdaki geniş politikaları adıyla düşürür ve kapsamlı politikaları yeniden kurar. `certificate-files bucket` adlı artık bucket için önce `docs/sql/cleanup_notifications_batched.sql` içindeki salt okunur kontrol çalıştırılır. Bu PR o bucket'ı silmez.
