# E1 | Pilot ekranlar

## Karşılaştırma

Önce: `f37f3ff`. Sonra: E1. Chrome, Playwright ve yerel Vite ile dört gerçek sayfa, iki tema ve beş genişlik. 1440 × 900 ve 390 × 844 için toplam 32 PNG. 320, 768 ve 1024 px genişliklerde ayrıca 900 px yükseklikte ölçüm yapıldı.

| Ekran | Açık 1440 | Açık 390 | Koyu 1440 | Koyu 390 |
|---|---|---|---|---|
| Dashboard | [Önce](audit/e1/before/dashboard-light-1440.png) / [Sonra](audit/e1/after/dashboard-light-1440.png) | [Önce](audit/e1/before/dashboard-light-390.png) / [Sonra](audit/e1/after/dashboard-light-390.png) | [Önce](audit/e1/before/dashboard-dark-1440.png) / [Sonra](audit/e1/after/dashboard-dark-1440.png) | [Önce](audit/e1/before/dashboard-dark-390.png) / [Sonra](audit/e1/after/dashboard-dark-390.png) |
| Firma yönetimi | [Önce](audit/e1/before/companies-light-1440.png) / [Sonra](audit/e1/after/companies-light-1440.png) | [Önce](audit/e1/before/companies-light-390.png) / [Sonra](audit/e1/after/companies-light-390.png) | [Önce](audit/e1/before/companies-dark-1440.png) / [Sonra](audit/e1/after/companies-dark-1440.png) | [Önce](audit/e1/before/companies-dark-390.png) / [Sonra](audit/e1/after/companies-dark-390.png) |
| Profil | [Önce](audit/e1/before/profile-light-1440.png) / [Sonra](audit/e1/after/profile-light-1440.png) | [Önce](audit/e1/before/profile-light-390.png) / [Sonra](audit/e1/after/profile-light-390.png) | [Önce](audit/e1/before/profile-dark-1440.png) / [Sonra](audit/e1/after/profile-dark-1440.png) | [Önce](audit/e1/before/profile-dark-390.png) / [Sonra](audit/e1/after/profile-dark-390.png) |
| Eğitim katılımı | [Önce](audit/e1/before/training-light-1440.png) / [Sonra](audit/e1/after/training-light-1440.png) | [Önce](audit/e1/before/training-light-390.png) / [Sonra](audit/e1/after/training-light-390.png) | [Önce](audit/e1/before/training-dark-1440.png) / [Sonra](audit/e1/after/training-dark-1440.png) | [Önce](audit/e1/before/training-dark-390.png) / [Sonra](audit/e1/after/training-dark-390.png) |

## Yöntem

- [Denetim betiği](../../tests/uiux/e1-audit.mjs): proje kökünde `node tests/uiux/e1-audit.mjs after`. Ana dal için aynı betiği ilgili temiz çalışma ağacında `before` parametresiyle çalıştırın. Çıktı varsayılan olarak `node_modules/.e1-<aşama>-<zaman>` altına gider. İsteğe bağlı üçüncü argüman yeni bir çıktı dizinidir.
- Yerel tarayıcıda sentetik kullanıcı, profil ve bir firma; yerel servis yanıtları tarayıcıda taklit edildi. Harici istekler engellendi, çerez yönetiminde Reddet seçildi. Gerçek müşteri verisi yok. Harici font isteği de engellendi; yüklü font veya sistem yedeği kullanılmış olabilir.
- Her ekran ve temada normal boyut ile `html` yazı boyutu %200 ölçüldü. Belge ve içerik genişliği, düğme, KPI ve h1 taşması incelendi. Sadece normal boyutta PNG alındı. Bu yöntem tarayıcı yakınlaştırmasının eşdeğeri değildir.
- [Son ölçümler](audit/e1/after/measurements.json): 40 koşul. İlk renkli kare, hesaplanan palet, odak ve kontrol sınırları, form renk düzeni, risk etiketi ve etkin eylemlerin en düşük kontrastı. Metin taraması düz, opak arka planlarda doğrudan metin taşıyan öğelerle sınırlı; gradyanlar, saydam yüzeyler, kapalı diyaloglar ve tüm etkileşim durumları bu ölçüme dahil değil.

## Sonuçlar

| Ölçüm | Açık | Koyu |
|---|---:|---:|
| Metin / kart | 15,52:1 | 15,16:1 |
| Yardımcı metin / kart | 6,24:1 | 8,93:1 |
| Ana eylem metni / zemin | 6,40:1 | 9,78:1 |
| Odak / kart | 5,22:1 | 10,24:1 |
| Girdi kenarı / kart | 3,77:1 | 5,12:1 |
| Risk renkleri / kart (en düşük) | 5,82:1 | 8,28:1 |

- Dashboard: temel kartlar ve düğmeler korunuyor. Firma yönetimi: risk etiketi metin ve ikonla birlikte gösteriliyor. Eğitim formunda açık tema yerel kontrolleri artık koyu renk düzeni kullanmıyor.
- Profil: pasif sekmelerde 1,16:1, demo düğmesinde 3,15:1 ve dört sayaçta okunamayan açık metin tespit edildi. Renkler semantik yüzeylere bağlandı. Dar ekranda özet metni artık kesilmek yerine satıra geçiyor.
- Ölçülen pilotlarda belge veya ana içerik düzeyinde yatay taşma saptanmadı. Tablo ve sekmelerin kendi kaydırma alanları korunuyor. Klavye odağı, sistem tercihi, yenileme ve azaltılmış hareket kontrolleri uygulandı.

Bu sonuçlar tüm sayfalar için WCAG uygunluk beyanı değildir. Üretim ortamına veya gerçek kullanıcı hesabına bağlanılmadı.
