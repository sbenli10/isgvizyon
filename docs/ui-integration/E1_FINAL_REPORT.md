# E1 | Industrial Intelligence Pro

**Kapsam:** Tasarım tokenları ve tema. `design/industrial-pro-integration` dalı, `origin/main` tabanı `f37f3ff614ac7e55d511233108e7f206f6569677`. Ayrı çalışma ağacı: `tmp/industrial-pro`. E0 belgeleri ve kullanıcıya ait beş mobil değişiklik ilk çalışma ağacında korundu.

## Uygulananlar

- Tek CSS kaynağı olarak industrial.css genişletildi. Kurumsal adlar ve Tailwind eşlemeleri korunarak Industrial Teal, yüzeyler, durum ve risk renkleri, boşluk, tipografi, gölge, hareket, odak, katman ve kontrol ölçüleri tanımlandı.
- Açık temada yerel kontrollerin koyu görünmesi düzeltildi. Koyu menü #0E2222 oldu. Oturum ve rota yükleme ekranları mevcut temayı kullanıyor. Kayıtlı tercih, sistem takibi, font yükleme ve tek sağlayıcı korundu.
- Profil rozetleri, sekmeleri, sayaçları, ölçüm kartları ve demo eylemi semantik renkleri kullanıyor. Risk gösterimi için ayrı görsel sınıf eklendi. Bileşen API'leri, sayfa yapısı ve hesaplama kuralları değişmedi.

## Karşılaştırma

| Kontrol | Ana dal | E1 |
|---|---:|---:|
| TypeScript | 0 hata | 0 hata |
| Vitest geçen / atlanan | 237 / 28 | 237 / 28 |
| Üretim build | Geçti | Geçti |
| npm audit --omit=dev | 0 açık | 0 açık |
| ESLint, değişen JS/TS dosyaları | 10 hata, 7 uyarı | 10 hata, 7 uyarı |
| CI Quality Guard | Geçti | Geçti |
| İlk JS (ham, guard) | 626,79 KB | 626,82 KB |
| CSS (ham, dist/assets) | 464.151 bayt | 467.032 bayt |

İlk JS artışı 0,03 KB. 680 KB sınırına 53,18 KB kaldı. CSS artışı 2.881 bayt (%0,62). Üretim paketi ve bağımlılık sürümleri değiştirilmedi; katalog ve test verileri üretim girişine eklenmedi.

ESLint bulguları aynı dosyaların main sürümleriyle karşılaştırıldı; yeni bulgu yok. Mevcut `no-explicit-any` ve hook bağımlılık uyarıları kapsam dışında. İlk paralel test turunda sertifika depolama politikası sözleşme testi 5 saniyelik süre sınırına takıldı. Tek işçiyle tekrar çalıştırıldı; test veya zaman aşımı değiştirilmedi. 28 canlı Edge Function entegrasyon testi atlandı, başarılı sayılmadı.

## Görsel sonuç ve sınırlar

Dört pilot, iki tema, beş genişlik: 40 koşul. 32 önce/sonra görüntüsü. Normal ve %200 kök yazı boyutunda belge veya ana içerik taşması saptanmadı. Ölçülen aktif ana düğmelerde en düşük kontrast açıkta 6,40:1, koyuda 9,78:1. Profildeki düşük kontrastlı sayaçlar ve düğmeler düzeltildi. Tarayıcı kontrolleri yerel, sentetik ve sınırlı kapsamlıdır; tam WCAG veya canlı servis doğrulaması değildir.

- [Tokenlar](E1_TOKEN_MAPPING.md)
- [Tema](E1_THEME_REPORT.md)
- [Görsel denetim ve ekran görüntüleri](E1_VISUAL_REPORT.md)

**Sınır:** Backend, Supabase, SQL, Auth, RLS, API, native mobil, kit kaynakları ve paket tanımları değişmedi. Push, merge ve dağıtım yapılmadı. E2 için ayrı onay gerekir.
