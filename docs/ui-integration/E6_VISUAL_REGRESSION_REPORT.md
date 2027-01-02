# E6 | Tarayıcı ve görsel regresyon

[Playwright betiği](../../tests/uiux/e6-audit.mjs) yerel Vite ve Chrome kullanır. Ağ yalnız yerel uygulama ile taklit API'ye açıktır. Önce görselleri, kaynak ağacı f5e950f ile eşleşen E5 worktree'sinden alındı. Müşteri, sağlık ve kimlik verisi yok.

| Ekran | E5 masaüstü | E6 masaüstü | E5 mobil | E6 mobil | E6 koyu |
|---|---|---|---|---|---|
| adep-plans | [1440](audit/e6/before/adep-plans-1440-light.png) | [1440](audit/e6/final/adep-plans-1440-light.png) | [390](audit/e6/before/adep-plans-390-light.png) | [390](audit/e6/final/adep-plans-390-light.png) | [390](audit/e6/final/adep-plans-390-dark.png) |
| annual-plans | [1440](audit/e6/before/annual-plans-1440-light.png) | [1440](audit/e6/final/annual-plans-1440-light.png) | [390](audit/e6/before/annual-plans-390-light.png) | [390](audit/e6/final/annual-plans-390-light.png) | [390](audit/e6/final/annual-plans-390-dark.png) |
| assignment-letters | [1440](audit/e6/before/assignment-letters-1440-light.png) | [1440](audit/e6/final/assignment-letters-1440-light.png) | [390](audit/e6/before/assignment-letters-390-light.png) | [390](audit/e6/final/assignment-letters-390-light.png) | [390](audit/e6/final/assignment-letters-390-dark.png) |
| board-meetings-guide | [1440](audit/e6/before/board-meetings-guide-1440-light.png) | [1440](audit/e6/final/board-meetings-guide-1440-light.png) | [390](audit/e6/before/board-meetings-guide-390-light.png) | [390](audit/e6/final/board-meetings-guide-390-light.png) | [390](audit/e6/final/board-meetings-guide-390-dark.png) |
| capa | [1440](audit/e6/before/capa-1440-light.png) | [1440](audit/e6/last/capa-1440-light.png) | [390](audit/e6/before/capa-390-light.png) | [390](audit/e6/last/capa-390-light.png) | [390](audit/e6/last/capa-390-dark.png) |
| egitim-katilimi | [1440](audit/e6/before/egitim-katilimi-1440-light.png) | [1440](audit/e6/final/egitim-katilimi-1440-light.png) | [390](audit/e6/before/egitim-katilimi-390-light.png) | [390](audit/e6/final/egitim-katilimi-390-light.png) | [390](audit/e6/final/egitim-katilimi-390-dark.png) |
| health-surveillance | [1440](audit/e6/before/health-surveillance-1440-light.png) | [1440](audit/e6/final/health-surveillance-1440-light.png) | [390](audit/e6/before/health-surveillance-390-light.png) | [390](audit/e6/final/health-surveillance-390-light.png) | [390](audit/e6/final/health-surveillance-390-dark.png) |
| incidents | [1440](audit/e6/before/incidents-1440-light.png) | [1440](audit/e6/final/incidents-1440-light.png) | [390](audit/e6/before/incidents-390-light.png) | [390](audit/e6/final/incidents-390-light.png) | [390](audit/e6/final/incidents-390-dark.png) |
| inspections | [1440](audit/e6/before/inspections-1440-light.png) | [1440](audit/e6/final/inspections-1440-light.png) | [390](audit/e6/before/inspections-390-light.png) | [390](audit/e6/final/inspections-390-light.png) | [390](audit/e6/final/inspections-390-dark.png) |
| nace-query | [1440](audit/e6/before/nace-query-1440-light.png) | [1440](audit/e6/final/nace-query-1440-light.png) | [390](audit/e6/before/nace-query-390-light.png) | [390](audit/e6/final/nace-query-390-light.png) | [390](audit/e6/final/nace-query-390-dark.png) |
| periodic-controls | [1440](audit/e6/before/periodic-controls-1440-light.png) | [1440](audit/e6/final/periodic-controls-1440-light.png) | [390](audit/e6/before/periodic-controls-390-light.png) | [390](audit/e6/final/periodic-controls-390-light.png) | [390](audit/e6/final/periodic-controls-390-dark.png) |
| ppe-management | [1440](audit/e6/before/ppe-management-1440-light.png) | [1440](audit/e6/final/ppe-management-1440-light.png) | [390](audit/e6/before/ppe-management-390-light.png) | [390](audit/e6/final/ppe-management-390-light.png) | [390](audit/e6/final/ppe-management-390-dark.png) |
| risk-wizard | [1440](audit/e6/before/risk-wizard-1440-light.png) | [1440](audit/e6/last/risk-wizard-1440-light.png) | [390](audit/e6/before/risk-wizard-390-light.png) | [390](audit/e6/last/risk-wizard-390-light.png) | [390](audit/e6/last/risk-wizard-390-dark.png) |
| safety-library | [1440](audit/e6/before/safety-library-1440-light.png) | [1440](audit/e6/final/safety-library-1440-light.png) | [390](audit/e6/before/safety-library-390-light.png) | [390](audit/e6/final/safety-library-390-light.png) | [390](audit/e6/final/safety-library-390-dark.png) |

1440 × 900 ve 390 × 844. DÖF ve ADEP örnek kayıt sayısı iki sürümde aynı değil. 28 önce, 186 sonra görseli. [Fine-Kinney sonucu](audit/e6/final/fine-kinney-light.png) · [EK-2](audit/e6/extra/health-surveillance-ek2-390-dark.png) · [KKD formu](audit/e6/stress/ppe-management-kkd-390-light.png) · [Evrak](audit/e6/extra/profile-documents-1440-light.png) · [Erişim engeli](audit/e6/role/form-builder-390-light.png) · [Hata](audit/e6/error/inspections-390-light.png).

## Ölçüm

44 rota/görünüm × 2 tema × 8 genişlik (320, 360, 390, 768, 1024, 1366, 1440, 1920) × 2 kök yazı boyutu (normal, %200). 1.408 son ölçümde belge genişliği ekranı aşmadı. Geniş tabloların kendi kaydırma alanları korunur. Bu kontrol içerik kırpılması veya tüm WCAG ölçütleri için garanti değildir.

- [Ana tur](audit/e6/final/measurements.json): 33 rota. DÖF açık temada 26 kayıtla zaman aşımına uğradı; bu turdaki DÖF, bulgular, risk ve KKD formu sonuçları yerine aşağıdaki tekrarlar esas alındı.
- [Tekrar](audit/e6/last/measurements.json): 6 görünüm, 26 bulgu ile DÖF iki temada geçti. Kanıt/hatırlatma bölümleri açılır hale getirildi. Arama, üç termin durumu ve yöntem seçimi geçti.
- [Ek ekranlar](audit/e6/extra/measurements.json): profil eğitim ve evrak, EK-2, firma arşivi. KKD formunda 768 px genişlikte 30 px taşma vardı. [Son KKD ölçümü](audit/e6/stress/measurements.json) adımlar arasındaki çizgi kaldırıldıktan sonra geçti.
- [Yetki](audit/e6/role/measurements.json) ve [hata](audit/e6/error/measurements.json) ayrı koşular. Denetim penceresinde boş form, Escape ve odak dönüşü, bulgu filtre/sayfalama, kurul PDF imzası ve Excel şablon indirme doğrulandı. Role bağlı görünüm testi gerçek RLS doğrulaması değildir.

Ölçümler modül grupları halinde yapıldı. Dosyalar her koşunun ham ölçümlerini içerir. E6_STRESS=1 ile DÖF 26 kayıt kullanır. E6_FAST=1 yalnız açık temada iki genişliği ölçer. E6_VIEWER, E6_LOCKED ve E6_ERROR ayrı test durumlarıdır. Tam iş akışı doğrulama durumu için [kapsam CSV](E6_MODULE_COVERAGE.csv).
