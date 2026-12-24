# Phase 2.2b — canlı Security Advisor

Bu dosyadaki SQL canlı veritabanına sahip onayı olmadan uygulanmaz.

## Bildirim şişmesi

Canlı `notifications` tablosu 726.416 satır / 533 MB. Repoda görülen yazıcılar:

- Cron Edge Function `generate-notifications`, `generate_all_notifications()` çağırır.
- O fonksiyon `generate_risk_notifications`, `generate_finding_notifications`, `generate_new_employee_notifications` ve `generate_plan_review_notifications` adlarıyla anılır. Bu gövdeler migration arşivinde yoktur; canlıda durur.
- Mobil DÖF / olay / KKD / saha bildirimleri olay anahtarıyla tekilleşir.
- Bazı CAPA oluşturma fonksiyonları `notifications` tablosuna olay anahtarı olmadan yazar.

Kök neden: zamanlanmış üretici aynı hatırlatmayı her koşuda yeniden ekler ve eski satırlar silinmez. 726 bin satır bu tekrarın birikimidir.

Önlem:

- `prevent_duplicate_notifications` aynı kullanıcı + anahtar için 7 gün içinde ikinci insert'i düşürür.
- Yeni satırlara 30 günlük `expires_at` yazılır.
- `generate-notifications` her koşuda en fazla 4 × 5.000 eski/okunmuş/süresi dolmuş satırı siler.

Geçmiş temizlik: `docs/sql/cleanup_notifications_batched.sql`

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
