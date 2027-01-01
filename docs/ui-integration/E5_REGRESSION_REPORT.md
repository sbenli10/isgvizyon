# E5 | Regresyon

E4 cd13e3c ile birleştirilmiş E5 karşılaştırması. TypeScript sıfır hata; Vitest 255 → 259 başarılı, 28 atlanan entegrasyon testi. İki maskeleme ve iki ana dal navigasyon testi dahil. İlk koşularda tekil başarısızlıklar görüldü. Tarayıcıyla eşzamanlı bir koşuda tenantIsolationContracts testi 5 saniyelik süreye takıldı; ayrı çalıştırmada 4/4 ve ardından tam paket başarılı. Test süre sınırı değiştirilmedi.

Üretim bağımlılıklarında npm audit --omit=dev 0 açık. Yeni paket yok. ESLint değişen TS/TSX, test ve tarayıcı betiğinde 46 hata ve 10 uyarı; aynı dosyaların E4 karşılaştırması 46 hata ve 10 uyarı. Mevcut explicit-any, hook ve fast-refresh bulguları. Yeni hata yok, lint genel olarak yeşil değil.

[Playwright](../../tests/uiux/e5-audit.mjs): iki temada liste, tablo/kart, firma ve çalışan araması, tehlike filtresi, filtre temizleme, çalışan sayfalama, detay, yeni/düzenleme ekranları, boş çalışan formu, hata görünümü, Excel menüsü, Escape ve açan düğmeye odak dönüşü. Kimlik numarası detay metninde açık değil. Gerçek dosya içe/dışa aktarımı, yazma işlemleri, silme, rol matrisi ve canlı entegrasyon test edilmedi. Tam kontrast taraması yapılmadı.

Üretim derlemesi ve CI Quality Guard geçti. İlk JS 626,83 → 626,96 KB (680 KB sınırı); CSS 463588 → 464108 bayt. [Görseller](E5_VISUAL_REPORT.md).
