# E3 | Görsel kanıt

[Playwright senaryosu](../../tests/uiux/e3-audit.mjs), yerel Vite ve başsız Chrome. Dış istekler engellendi. API yanıtları sentetik; servis çalışanları kapalı. E2: 24, E3: 30 görüntü. [E2 ölçümleri](audit/e3/before/measurements.json) · [E3 ölçümleri](audit/e3/after/measurements.json).

| Görünüm | Açık | Koyu |
|---|---|---|
| 320 px | [Önce](audit/e3/before/light-320.png) / [Sonra](audit/e3/after/light-320.png) | [Önce](audit/e3/before/dark-320.png) / [Sonra](audit/e3/after/dark-320.png) |
| 360 px | [Önce](audit/e3/before/light-360.png) / [Sonra](audit/e3/after/light-360.png) | [Önce](audit/e3/before/dark-360.png) / [Sonra](audit/e3/after/dark-360.png) |
| 390 px | [Önce](audit/e3/before/light-390.png) / [Sonra](audit/e3/after/light-390.png) | [Önce](audit/e3/before/dark-390.png) / [Sonra](audit/e3/after/dark-390.png) |
| 768 px | [Önce](audit/e3/before/light-768.png) / [Sonra](audit/e3/after/light-768.png) | [Önce](audit/e3/before/dark-768.png) / [Sonra](audit/e3/after/dark-768.png) |
| 1024 px | [Önce](audit/e3/before/light-1024.png) / [Sonra](audit/e3/after/light-1024.png) | [Önce](audit/e3/before/dark-1024.png) / [Sonra](audit/e3/after/dark-1024.png) |
| 1366 px | [Önce](audit/e3/before/light-1366.png) / [Sonra](audit/e3/after/light-1366.png) | [Önce](audit/e3/before/dark-1366.png) / [Sonra](audit/e3/after/dark-1366.png) |
| 1440 px | [Önce](audit/e3/before/light-1440.png) / [Sonra](audit/e3/after/light-1440.png) | [Önce](audit/e3/before/dark-1440.png) / [Sonra](audit/e3/after/dark-1440.png) |
| 1920 px | [Önce](audit/e3/before/light-1920.png) / [Sonra](audit/e3/after/light-1920.png) | [Önce](audit/e3/before/dark-1920.png) / [Sonra](audit/e3/after/dark-1920.png) |
| Dar menü | [Önce](audit/e3/before/light-collapsed.png) / [Sonra](audit/e3/after/light-collapsed.png) | [Önce](audit/e3/before/dark-collapsed.png) / [Sonra](audit/e3/after/dark-collapsed.png) |
| Mobil menü | [Önce](audit/e3/before/light-drawer.png) / [Sonra](audit/e3/after/light-drawer.png) | [Önce](audit/e3/before/dark-drawer.png) / [Sonra](audit/e3/after/dark-drawer.png) |
| Bildirimler | [Önce](audit/e3/before/light-notifications.png) / [Sonra](audit/e3/after/light-notifications.png) | [Önce](audit/e3/before/dark-notifications.png) / [Sonra](audit/e3/after/dark-notifications.png) |
| Hızlı işlemler | [Sonra](audit/e3/after/light-quick.png) | [Sonra](audit/e3/after/dark-quick.png) |
| Komut paleti | [Sonra](audit/e3/after/light-palette.png) | [Sonra](audit/e3/after/dark-palette.png) |
| Hesap | [Sonra](audit/e3/after/light-account.png) | [Sonra](audit/e3/after/dark-account.png) |

Sistem teması, koyu işletim sistemi tercihi: [Ücretsiz görüntüleyici önce](audit/e3/before/system-viewer.png) / [sonra](audit/e3/after/system-viewer.png), [yönetici önce](audit/e3/before/system-admin.png) / [sonra](audit/e3/after/system-admin.png). Bu görüntüler ana paneldeki menü görünürlüğünü karşılaştırır, yönetici ekranını değil.

## Sonuç

- 8 genişlik × 2 tema × 2 metin boyutu: 32 ölçüm. Normal ve %200 kök yazı boyutunda panel belgesi ile header kendi sınırlarında kaldı. Bu yöntem tarayıcı yakınlaştırması değildir. Görseller normal metin boyutundadır.
- Her genişlikte arama açılışından hemen sonra Escape ve odak dönüşü. Yapay gecikme veya Tab yok. Ctrl+K, Cmd+K, Türkçe arama, favori kaydı, mobil menü, dar menü, bildirim ve hesap menüsü doğrulandı.
- Ücretsiz görüntüleyici, OSGB uzmanı ve yönetici oturumu ile menü sonuçları kontrol edildi. Sistem → açık → sistem geçişi başarılı. Ücretsiz senaryoda bildirim listesi boş; uzman senaryosunda tek sentetik bildirim okundu ve yönlendirmesi çalıştı.
- Tüm modüllerin içerikleri, gerçek kullanıcı erişimleri, tam erişilebilirlik ve gerçek cihazlar doğrulanmadı. Bu aşama kabuğa odaklanır.

Tekrar: `node tests/uiux/e3-audit.mjs after`. E2 referansı ayrı kopyada aynı senaryonun `before` seçeneğiyle alındı. Çıktı mevcut klasörü ezmez.
