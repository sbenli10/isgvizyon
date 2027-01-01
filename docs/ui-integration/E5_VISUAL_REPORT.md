# E5 | Görsel doğrulama

[Chrome / Playwright](../../tests/uiux/e5-audit.mjs), yerel Vite, sentetik veriler. Ağ istekleri yerel uygulama ve taklit API ile sınırlandı. 27 firma ve 26 çalışan; gerçek müşteri, sağlık kaydı veya gerçek kimlik kullanılmadı.

| Görünüm | Önce | Sonra |
|---|---|---|
| Firma · 1440 × 900 · Açık | [E4](audit/e5/before/companies-1440-light.png) | [E5](audit/e5/after/companies-1440-light.png) |
| Firma · 1440 × 900 · Koyu | [E4](audit/e5/before/companies-1440-dark.png) | [E5](audit/e5/after/companies-1440-dark.png) |
| Firma · 390 × 844 · Açık | [E4](audit/e5/before/companies-390-light.png) | [E5](audit/e5/after/companies-390-light.png) |
| Firma · 390 × 844 · Koyu | [E4](audit/e5/before/companies-390-dark.png) | [E5](audit/e5/after/companies-390-dark.png) |
| Çalışan · 1440 × 900 · Açık | [E4](audit/e5/before/employees-1440-light.png) | [E5](audit/e5/after/employees-1440-light.png) |
| Çalışan · 1440 × 900 · Koyu | [E4](audit/e5/before/employees-1440-dark.png) | [E5](audit/e5/after/employees-1440-dark.png) |
| Çalışan · 390 × 844 · Açık | [E4](audit/e5/before/employees-390-light.png) | [E5](audit/e5/after/employees-390-light.png) |
| Çalışan · 390 × 844 · Koyu | [E4](audit/e5/before/employees-390-dark.png) | [E5](audit/e5/after/employees-390-dark.png) |

[Önce ölçümleri](audit/e5/before/measurements.json) · [Sonra ölçümleri](audit/e5/after/measurements.json)

320, 360, 390, 768, 1024, 1366, 1440 ve 1920 px; iki sayfa, iki tema, normal ve %200 kök yazı boyutu. E4'te 320 px çalışan görünümünde büyütmede 27 px taşma. E5'te 64 ölçümde belge genişliği görünümden büyük değil. Bu ölçüm tüm metinlerin kırpılmadığını veya WCAG uyumunu kanıtlamaz. Mobilde kart modu, geniş ekranda tablo modu. Önce ve sonra koşularında cihaz kapasitesi farklı olduğundan masaüstü başlangıç görünümü değişebilir.

[Detay](audit/e5/after/company-detail-light.png) · [Firma formu](audit/e5/after/company-create-mobile-dark.png) · [Çalışan detayı](audit/e5/after/employee-detail-mobile-light.png) · [Yeni çalışan](audit/e5/after/employee-create-mobile-dark.png) · [Düzenleme](audit/e5/after/employee-edit-mobile-light.png) · [Filtre](audit/e5/after/company-filter-dark.png) · [Firma hatası](audit/e5/after/companies-error-light.png) · [Çalışan hatası](audit/e5/after/employees-error-light.png)

Açık temada eski renkli panel kurallarının soluklaştırdığı metinler düzeltildi. Mobil formda sabit düğmeler ve kayan alanlar ayrıldı. Önceki sihirbazda düzenleme sonrası yeni kayıt düğmesi düzenleme taslağını açabildiği için önceki oluşturma görseli bağımsız yeni kaydı kanıtlamaz.
