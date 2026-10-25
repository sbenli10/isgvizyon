# İSGVizyon Mobil — Faz 1–3A

Mobil uygulama mevcut web uygulamasıyla aynı Supabase Auth, PostgreSQL, RLS, Storage, organizasyon ve plan altyapısını kullanır.

## Kurulum ve doğrulama

```bash
cd mobile
npm install
npm run start
npm run android
npm run ios
npm run typecheck
npm run lint
npm run test
npx expo-doctor
npx expo export --platform android --output-dir dist-android
```

Ortamda yalnız public Supabase URL ve publishable/anon key bulunmalıdır; `service_role` mobil pakete konulmaz.

## Faz 3A route'ları

- `/saha`: bugünkü görev, yaklaşan ziyaret, gecikme ve aktif ziyaret özeti.
- `/saha/gorevler`, `/saha/gorevler/[taskId]`: atanmış görev listesi ve güvenli durum işlemleri.
- `/saha/ziyaretler`, `/saha/ziyaretler/[visitId]`: ziyaret listesi ve detay.
- `/saha/ziyaretler/yeni`: SQLite taslaklı altı adımlı ziyaret planlama.
- `/saha/ziyaretler/[visitId]/tamamla`: özet, aksiyon, takip, kişi, tek seferlik konum ve kanıt akışı.

Kullanılan backend kaynakları `osgb_field_visits`, `osgb_visit_personnel`, `osgb_visit_evidence`, `osgb_tasks`, `isgkatip_companies`, `notifications` ve `osgb.access` feature anahtarıdır. Mevcut ziyaret durumları ve `osgb_service_event_type` enum'u korunur.

Konum yalnız kullanıcı başlatma/tamamlama komutuna bastığında foreground izinle tek sefer alınır. İzin reddedilirse mevcut nullable konum modeline uygun olarak konumsuz devam edilir. Sunucu zamanı resmî başlangıç/bitiştir; cihaz zamanı yalnız denetim amaçlı istemci kayıt zamanıdır. Sürekli takip yoktur.

Kanıtlar JPEG olarak yeniden kodlanır, EXIF/GPS temizlenir, private `osgb-visit-evidence` bucket'a kullanıcı/organizasyon/işlem yoluyla yüklenir ve veritabanında kalıcı Storage referansı tutulur.

Migration geçmişi uzlaştırılmadan production `db push` çalıştırılmamalıdır. Önce staging'de iki kullanıcıyla atama izolasyonu, eşzamanlı başlatma/tamamlama, Storage RLS, kamera ve konum izin reddi test edilmelidir.

## Faz 3B — Ramak Kala ve İş Kazası İlk Bildirimi

Yeni route'lar:

- `/olaylar`: organizasyon kapsamlı olay listesi, arama, tür/durum filtreleri ve sayfalama
- `/olaylar/yeni`: ramak kala veya iş kazası için yedi adımlı ilk bildirim
- `/olaylar/[incidentId]`: rol bazlı olay detayı ve kısa süreli signed URL'ler
- `/olaylar/[incidentId]/ilk-inceleme`: salt okunur ilk olay özeti

Backend kaynağı mevcut `incident_reports`, `incident_attachments` ve `incident_actions` tablolarıdır. `20261003180000_mobile_incident_initial_reports.sql` migration'ı organizasyon kapsamı, idempotency, sunucuda olay numarası, aktivite kaydı ve bildirim tekilleştirmesi ekler. Sağlık/yaralanma özeti `incident_health_details`, tanıklar `incident_witnesses` tablosunda ayrı RLS kurallarıyla tutulur. Liste sorgusu teşhis, T.C. kimlik, koordinat, tanık iletişimi veya Storage yolu döndürmez.

Fotoğraflar JPEG'e yeniden kodlanır ve EXIF/GPS metadata korunmaz. PDF ve JPEG dosyaları en fazla 5 MB, toplam en fazla altı dosya olacak şekilde private `incident-files` bucket'ına yüklenir. Taslaklar Expo SQLite'ta kullanıcı ve aktif organizasyon kapsamında saklanır; RPC başarılı olmadan silinmez.

Faz 3B resmî SGK bildirimi göndermez, sabit bir yasal süre hesaplamaz ve resmî gönderim numarası üretmez. Kök neden incelemesi, resmî bildirim entegrasyonu, gelişmiş olay düzeltmesi, risk/DÖF üretimi, push notification ve scheduler sonraki fazlara bırakılmıştır. Sürekli konum takibi ve genel amaçlı çevrimdışı mutation kuyruğu yoktur.

## İSG Uzmanı Çalışma Masam

Ana sekme `Çalışma Masam` olarak düzenlenmiştir. Günlük görev, ziyaret, yaklaşan DÖF ve devam eden denetim sayıları; bugün/yaklaşan/geciken işler ve uzmana atanmış firmalar `get_mobile_specialist_work_desk` RPC'sinden alınır. Tarih sınırları sunucuda `Europe/Istanbul` saat dilimiyle hesaplanır.

Firma kapsamı `osgb_personnel` içindeki aktif `igu` profili ile `osgb_assignments` içindeki aktif uzman atamalarından üretilir. İstemci kullanıcı veya organizasyon kimliğini RPC'ye göndermez. RPC `auth.uid()`, aktif çalışma alanı ve aktif üyeliği doğrular; sağlık, tanık, T.C. kimlik ve olay ayrıntıları döndürmez.

Yerel denetim, risk, DÖF, AI DÖF, ziyaret, olay ve KKD taslak özetleri yalnız mevcut kullanıcı ve aktif organizasyon kimliğiyle SQLite'tan okunur. Organizasyon değişiminde mevcut query-cache temizleme akışı çalışma masası sorgularını da iptal edip kaldırır.

`20261009120000_mobile_specialist_work_desk.sql` production'a otomatik uygulanmaz. Migration geçmişi uzlaştırıldıktan sonra staging ortamında atama kapsamı, firma eşleştirmesi, RLS ve Europe/Istanbul gün sınırı doğrulanmalıdır.
