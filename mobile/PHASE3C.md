
## Faz 3C — Olay inceleme

Mobil olay detayından zaman çizelgesi, bulgular, doğrulanmış 5 Neden/Ishikawa kök neden modeli, aksiyonlar ve kapatma ekranlarına erişilir. İlk bildirim salt okunurdur; düzeltmeler gerekçeli geçmiş RPC’siyle yapılmalıdır. İş kazası detayı oluşturan, atanmış inceleyen ve doğrulanmış yönetim/uzman rolleriyle; sağlık özeti ise aktif `hekim` OSGB atamasıyla sınırlandırılmıştır. Sağlık ve tanık okumaları denetim kaydına yazılır.

Risk ve DÖF dönüşümleri `20261004120000_mobile_risk_and_capa.sql` ile `20261005120000_mobile_capa_workflow.sql` uygulanmışsa çalışır. `isgkatip_companies` ile `companies` arasında doğrulanmış eşleme yoksa işlem güvenli biçimde reddedilir. Migration geçmişi eşitlenmeden production `db push` çalıştırılmamalıdır.

İnceleme taslakları Expo SQLite içinde kullanıcı + organizasyon + olay kapsamında saklanır. Final durum geçişleri çevrimiçi RPC gerektirir. Resmî SGK gönderimi, hukuki değerlendirme ve ayrıntılı tedavi yönetimi kapsam dışıdır.
