# UI/UX 2 | Industrial Intelligence Pro

**Kapsam:** [Tasarım sistemi](UIUX2_DESIGN_SYSTEM.md) · [Bileşenler](UIUX2_COMPONENT_GUIDELINES.md) · [Tema](UIUX2_THEME_REPORT.md) · [Erişilebilirlik](UIUX2_ACCESSIBILITY_REPORT.md).

C'nin risk işaretleri, B'nin sade yüzeyleri ve A'nın kurumsal düzeni. Yeni IconButton, KpiCard, StatusIndicator, RiskIndicator, PageHeader, SectionHeader ve ThemeMenu. Mevcut Button, form, tablo, sayfalama, açılır yüzey, durum, bildirim ve menü bileşenleri güncellendi. Mevcut API'ler, veri kaynakları ve yetkiler korundu. Üretim rotası, yeni bağımlılık veya font eklenmedi.

## Pilot karşılaştırmaları

Önce: UI/UX 1 çekimleri, koyu tema. Sonra: yerel Chrome, sentetik veriler. UI/UX 1 örnek yanıtlarında firma sayacı sıfır görünmesine rağmen üç kayıt vardı; yeni örneklerde sayım yanıtları da sağlandı. Bu fark ürün verisi veya veri erişimi değişikliği değildir.

| Ekran | Masaüstü 1440×900 | Telefon 390×844 |
|---|---|---|
| Dashboard | [Önce](audit/uiux2/before-dashboard-1440x900.jpg) · [Koyu](audit/uiux2/dashboard-1440-dark.jpg) · [Açık](audit/uiux2/dashboard-1440-light.jpg) | [Önce](audit/uiux2/before-dashboard-390x844.jpg) · [Koyu](audit/uiux2/dashboard-390-dark.jpg) · [Açık](audit/uiux2/dashboard-390-light.jpg) |
| Firma yönetimi | [Önce](audit/uiux2/before-companies-1440x900.jpg) · [Koyu](audit/uiux2/companies-1440-dark.jpg) · [Açık](audit/uiux2/companies-1440-light.jpg) | [Önce](audit/uiux2/before-companies-390x844.jpg) · [Koyu](audit/uiux2/companies-390-dark.jpg) · [Açık](audit/uiux2/companies-390-light.jpg) |
| Eğitim | [Önce](audit/uiux2/before-training-1440x900.jpg) · [Koyu](audit/uiux2/egitim-katilimi-1440-dark.jpg) · [Açık](audit/uiux2/egitim-katilimi-1440-light.jpg) | [Önce](audit/uiux2/before-training-390x844.jpg) · [Koyu](audit/uiux2/egitim-katilimi-390-dark.jpg) · [Açık](audit/uiux2/egitim-katilimi-390-light.jpg) |

Açılış betiği ve sağlayıcıdaki koyu tema zorlamaları kaldırıldı. Sistem, açık ve koyu tercihleri, sayfa yenileme ve sistem değişimi test edildi. Dashboard 390/529 → 390/390 px; 45 tek satır. Tehlike filtreleri klavyeyle kullanılabilir. Ziyaret kontrastı 1,73:1 → 6,40:1 açık ve 9,78:1 koyu. Üç kartta altı ikon düğmesi erişilebilir ad taşıyor. Eğitim tarihi ve seçim alanları etiketli.

## Kalite

- TypeScript, üretim build, CI Quality Guard geçti. 234 yerel test geçti (223 mevcut + 11 yeni), 28 entegrasyon testi atlandı. İzole Playwright testi geçti. Production npm audit: 0 açık.
- ESLint: değişen dosyalarda main ile aynı 58 hata; yeni hata yok. Tam lint yeşil değil.
- Başlangıç JS: bildirilen 626,77 KB → yerel 627,19 KB (+0,42 KB). 680 KB sınırının 52,81 KB altında. Lazy yükleme ve CI bütçesi korundu.
- 48 normal genişlik kontrolü ve üç %200 kök font kontrolü. [Açık konular](UIUX2_ACCESSIBILITY_REPORT.md): hızlı Escape, gerçek cihaz, ekran okuyucu, eski ekranlarda tema tutarlılığı. WCAG uygunluğu garantisi verilmez.

## Teslim

Taban 08c65c1 (PR #21), dal design/uiux-2-design-system. [Commit geçmişi](https://github.com/sbenli10/isgvizyon/commits/design/uiux-2-design-system/) · [PR ve Preview durumu](https://github.com/sbenli10/isgvizyon/pulls?q=is%3Apr+head%3Adesign%2Fuiux-2-design-system). Dağıtım sonuçları PR kontrollerinde izlenir. UI/UX 1 ve mobile/ değişiklikleri kapsam dışında. Production merge veya deployment yok. UI/UX 3 için ayrıca onay gerekir.
