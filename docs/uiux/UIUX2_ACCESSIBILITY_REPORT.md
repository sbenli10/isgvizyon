# Erişilebilirlik | UI/UX 2

Hedef WCAG 2.2 AA. Bu bir uygunluk beyanı değildir. Chrome ve Playwright ile yerel Vite; yalnızca sentetik oturum ve veri. Harici istekler engellendi. Gerçek müşteri, kayıt, silme veya AI işlemi yok.

## Ölçümler

| Çift | Açık | Koyu |
|---|---:|---:|
| Ana metin / kart | 15,52 | 15,16 |
| İkincil metin / kart | 6,24 | 8,93 |
| Tehlike / kart | 6,64 | 8,28 |
| Uyarı / kart | 6,57 | 11,65 |
| Başarı / kart | 7,13 | 10,14 |
| Bilgi / kart | 6,90 | 9,62 |
| Input sınırı / kart | 3,77 | 5,12 |
| Odak / kart | 6,38 | 10,41 |
| Ziyaret düğmesi | 6,40 | 9,78 |

WCAG bağıl parlaklık formülü, opak token çiftleri. Ziyaret düğmesi tarayıcıda beyaz/#006B63 ve #0A2826/#6BE0CB olarak doğrulandı; eski 1,73:1 kaldırıldı. Normal metin 4,5:1, büyük metin ve ilgili kontrol sınırları 3:1 hedefi. Diğer arka planlar, soluk durumlar ve eski özel renkler bu tablonun kapsamında değil.

- 3 ekran × 8 genişlik (320, 360, 390, 768, 1024, 1366, 1440, 1920) × 2 tema: 48 kontrolde belge ve görünür ana alan yatay farkı 0. 390'da 529 → 390; 768'de 561 → 496. 390'da kök yazı %200, koyu: üç pilotta da ana taşma 0. [Dashboard](audit/uiux2/dashboard-390-dark-zoom.jpg) · [Firma](audit/uiux2/companies-390-dark-zoom.jpg) · [Eğitim](audit/uiux2/egitim-katilimi-390-dark-zoom.jpg). Kök font büyütme tarayıcı zoom testi değildir.
- [Firma kartı](audit/uiux2/companies-card.jpg) üç kartta altı düzenle/sil düğmesi erişilebilir adla bulunuyor. [Eğitim](audit/uiux2/egitim-katilimi-390-light.jpg) tarih alanı etiketiyle bulunuyor. 45, 1.248 ve 100.000 tek satırda. Kart, ziyaret ve modal kapatma için mobil hedef en az 44 px. Girişte küçük bağlantılara daha geniş alan tanımlandı.
- Klavye: [ziyaret](audit/uiux2/dashboard-dialog.jpg), [DÖF](audit/uiux2/bulk-capa-dialog.jpg), [firma](audit/uiux2/profile-dialog.jpg) Enter ile açıldı. 12 Tab sonrası odak içeride; Escape sonrası tetikleyiciye döndü. Mobil menü de odağı geri verdi. Azaltılmış hareket tercihinde dashboard üzerinde sürekli animasyon görülmedi.
- Katalogda pencere açılır açılmaz Escape gönderilen ilk testte kapanış gerçekleşmedi. Pencere içinde Tab ile ilerledikten sonra Escape ve odak dönüşü geçti. Hızlı kapanış tekrar testi gerekli. Gerçek ekran okuyucu, mobil sanal klavye, zorunlu renkler, tüm eski modüller ve fiziksel dokunma testleri yapılmadı.
