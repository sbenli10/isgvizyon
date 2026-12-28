-- =============================================================================
-- FAZ 3.3 — SUPABASE & POSTGRESQL PERFORMANS ÖNERİ PAKETİ (MANUEL / YEDEK SONRASI)
-- Hedef Proje: elmdzekyyoepdrpnfppn
-- Tarih: 2026-12-28
--
-- ÖNEMLİ UYARI:
-- 1. Bu dosya yedekleme ertelenmiş olduğu için CANLI veritabanına UYGULANMAMIŞTIR.
-- 2. Tüm CREATE INDEX CONCURRENTLY ifadeleri transaction bloğu (BEGIN/COMMIT)
--    DIŞINDA, Supabase SQL Editor üzerinde tek tek çalıştırılmalıdır.
-- 3. Mevcut RLS politikalarına, SECURITY DEFINER fonksiyonlarına veya
--    organizasyon izolasyon kurallarına DOKUNULMAMIŞTIR.
-- 4. Hiçbir mevcut indeks otomatik silinmez; olası temizlik önerileri yalnızca
--    yorum olarak belgelenmiştir.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) profiles — expire_personal_trial_profiles() cron optimizasyonu
-- İyileştirilen sorgu: Her 30 dk çalışan expire_personal_trial_profiles()
--   (pg_stat_statements: 4.565 çağrı, ort. 129.04 ms, toplam 589 sn; 4.574 seq_scan)
-- Beklenen fayda: Trial durumunda olmayan profilleri tamamen atlayarak partial index scan.
-- Yazma / depolama maliyeti: Çok düşük (yalnızca subscription_status = 'trialing' satırları).
-- Mevcut indekslerle çakışma: Yok (profiles üzerinde trial_ends_at indeksi bulunmuyor).
-- Geri dönüş: DROP INDEX CONCURRENTLY IF EXISTS public.idx_profiles_trialing_ends_at;
-- -----------------------------------------------------------------------------
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_profiles_trialing_ends_at
  ON public.profiles (trial_ends_at)
  WHERE subscription_status = 'trialing';

-- -----------------------------------------------------------------------------
-- 2) organization_subscriptions — expire_trial_subscriptions() cron optimizasyonu
-- İyileştirilen sorgu: Her 30 dk çalışan expire_trial_subscriptions()
--   (pg_stat_statements: 4.565 çağrı, ort. 60.76 ms, toplam 277 sn; 8.677 seq_scan)
-- Beklenen fayda: Yalnızca aktif trial aboneliklerini tarayarak full table scan önleme.
-- Yazma / depolama maliyeti: Çok düşük (partial index).
-- Mevcut indekslerle çakışma: Yok (mevcut indeksler org_id/plan_code/stripe_* üzerine).
-- Geri dönüş: DROP INDEX CONCURRENTLY IF EXISTS public.idx_org_subscriptions_trialing_ends_at;
-- -----------------------------------------------------------------------------
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_org_subscriptions_trialing_ends_at
  ON public.organization_subscriptions (trial_ends_at)
  WHERE status = 'trialing';

-- -----------------------------------------------------------------------------
-- 3) notifications — Okunmamış bildirim sayacı ve bildirim zili (partial index)
-- İyileştirilen sorgu: useNotifications() header bell unread count & list
--   WHERE user_id = $1 AND is_read = false ORDER BY created_at DESC
-- Beklenen fayda: Mevcut idx_notifications_user_unread tüm okunmuş kayıtları da
--   indeksliyor. Partial index yalnızca okunmamış satırları tutarak boyutu ve I/O'yu düşürür.
-- Yazma / depolama maliyeti: Düşük (okundu işaretlenen satırlar indeksten çıkar).
-- Mevcut indekslerle çakışma: idx_notifications_user_unread(user_id, is_read, created_at DESC)
--   ile farklı predicate (partial); geçiş doğrulaması sonrası eski indeks ayrıca değerlendirilebilir.
-- Geri dönüş: DROP INDEX CONCURRENTLY IF EXISTS public.idx_notifications_user_unread_partial;
-- -----------------------------------------------------------------------------
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_user_unread_partial
  ON public.notifications (user_id, created_at DESC)
  WHERE is_read = false;

-- -----------------------------------------------------------------------------
-- 4) company_documents — Organizasyon & firma geçerlilik tarihi sorguları
-- İyileştirilen sorgu: OSGB evrak takibi, süresi yaklaşan belgeler ve firma belgeleri
--   (pg_stat_user_tables: 984 seq_scan vs 33 idx_scan)
-- Beklenen fayda: organization_id + status + valid_until ile tek indeks taraması.
-- Yazma / depolama maliyeti: Düşük (172 canlı satır, düşük yazma hızı).
-- Mevcut indekslerle çakışma: Mevcut indeksler yalnızca tek kolon (company_id, user_id).
-- Geri dönüş:
--   DROP INDEX CONCURRENTLY IF EXISTS public.idx_company_documents_org_status_valid_until;
--   DROP INDEX CONCURRENTLY IF EXISTS public.idx_company_documents_company_valid_until;
-- -----------------------------------------------------------------------------
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_company_documents_org_status_valid_until
  ON public.company_documents (organization_id, status, valid_until);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_company_documents_company_valid_until
  ON public.company_documents (company_id, valid_until);

-- -----------------------------------------------------------------------------
-- 5) certificate_jobs — Aktif kuyruk / worker taraması (partial index)
-- İyileştirilen sorgu: certificates-worker / certificates-status bekleyen iş sorguları
--   (pg_stat_user_tables: 1.381 seq_scan)
-- Beklenen fayda: Tamamlanan geçmiş işleri taramadan yalnızca queued/processing işleri bulur.
-- Yazma / depolama maliyeti: Çok düşük (yalnızca aktif işler).
-- Mevcut indekslerle çakışma: Yok (mevcut: certificate_jobs_certificate_idx).
-- Geri dönüş: DROP INDEX CONCURRENTLY IF EXISTS public.idx_certificate_jobs_active_queue;
-- -----------------------------------------------------------------------------
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_certificate_jobs_active_queue
  ON public.certificate_jobs (status, created_at)
  WHERE status IN ('queued', 'processing');

-- -----------------------------------------------------------------------------
-- 6) risk_assessments — Organizasyon + firma bazlı aktif risk değerlendirme listesi
-- İyileştirilen sorgu: Risk değerlendirme listesi (soft-delete is_deleted = false)
-- Beklenen fayda: Silinmiş değerlendirmeleri dışlayarak organizasyon/firma listelemesini hızlandırır.
-- Yazma / depolama maliyeti: Düşük.
-- Mevcut indekslerle çakışma: Yok (mevcut: org_id+created_at, company_id ayrı).
-- Geri dönüş: DROP INDEX CONCURRENTLY IF EXISTS public.idx_risk_assessments_org_company_active;
-- -----------------------------------------------------------------------------
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_risk_assessments_org_company_active
  ON public.risk_assessments (org_id, company_id, created_at DESC)
  WHERE is_deleted = false;

-- -----------------------------------------------------------------------------
-- 7) risk_items — Değerlendirme bazlı sıralı risk maddesi çekimi
-- İyileştirilen sorgu: RiskAssessmentEditor risk maddeleri (ORDER BY sort_order, score DESC)
-- Beklenen fayda: In-memory sort aşamasını kaldırır.
-- Yazma / depolama maliyeti: Düşük.
-- Mevcut indekslerle çakışma: idx_risk_items_assessment_id tek kolonludur; bu bileşik
--   indeks leading column (assessment_id) olarak mevcut filtreyi de kapsar.
-- Geri dönüş: DROP INDEX CONCURRENTLY IF EXISTS public.idx_risk_items_assessment_sort_score;
-- -----------------------------------------------------------------------------
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_risk_items_assessment_sort_score
  ON public.risk_items (assessment_id, sort_order, score DESC);

-- =============================================================================
-- ZATEN İYİ İNDEKSLENMİŞ TABLOLAR (EK İNDEKS GEREKMEDİ):
-- - ai_quota_reservations: idx_ai_quota_reservations_stale_reserved,
--   idx_ai_quota_reservations_org_feature_status, unique(org_id, feature_key, idempotency_key)
-- - feature_usage: unique(org_id, feature_key, period_key), idx_feature_usage_org_feature
-- - companies: idx_companies_organization_id_active(organization_id, is_active, created_at DESC)
-- - employees: idx_employees_user_company_active_first_name, idx_employees_active_company_first_name
-- - capa_notification_events / incident_notification_events / osgb_field_notification_events:
--   *_notification_id_fkey indeksleri mevcut (tarihsel 3.3M seq_scan sayacı indeks öncesi döneme ait)
-- =============================================================================

-- =============================================================================
-- BAKIM PENCERESİ ÖNERİLERİ (OTOMATİK ÇALIŞTIRILMAZ — YEDEK SONRASI PLANLAYIN):
--
-- A) notifications tablosu fiziksel şişme (bloat) geri kazanımı:
--    Canlı satır: 9.322 | Mevcut disk boyutu: 533 MB (table 428 MB, index 130 MB).
--    Geçmiş 717.724 mükerrer satır temizliği sonrası boş sayfaların geri kazanımı için
--    düşük trafikli bakım penceresinde:
--      -- REINDEX INDEX CONCURRENTLY public.idx_notifications_user_created;
--      -- REINDEX INDEX CONCURRENTLY public.idx_notifications_user_unread;
--      -- (Tam disk geri kazanımı gerekirse kısa lock penceresinde VACUUM FULL ANALYZE public.notifications;)
--
-- B) Kullanılmayan / mükerrer indeks gözlemi (OTOMATİK SİLMEYİN — 14 gün daha gözlemleyin):
--    - public.idx_notifications_user_created_at (56 MB, idx_scan = 0; idx_notifications_user_created ile örtüşüyor)
--    - public.idx_notifications_is_read (5 MB, idx_scan = 0; düşük kardinalite boolean)
--    - public.idx_notifications_category (5 MB, idx_scan = 0)
--
-- C) Büyük TOAST satırları incelemesi (salt okunur):
--    inspections (44 MB / 1 satır), bulk_capa_sessions (31 MB / 7 satır),
--    bulk_capa_entries (29 MB / 12 satır) — inline base64 görsellerin yeni kayıtlarda
--    Storage URL'e taşınması uzun vadede tablo boyutunu %90+ azaltır.
-- =============================================================================
