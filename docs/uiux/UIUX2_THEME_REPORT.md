# Tema | Neden ve doğrulama

Önceki [açılış betiği](../../public/theme-boot.js) her yüklemede denetron-theme değerini dark yapıyordu. [Sağlayıcı](../../src/components/theme-provider.tsx) aynı yazmayı tekrarlıyor ve forcedTheme="dark" kullanıyordu. [App](../../src/App.tsx) sistem tercihini kapatmıştı. Sonner ayrıca dark sabitiydi. Eski CSS renk kuralları semantik yazı renklerinin üzerine yazıyordu.

- Açılış betiği yalnızca okur, sistem tercihini değerlendirir ve ilk yüklemede sınıf ile color-scheme ayarlar. CSP değiştirilmedi. next-themes geçişleri ve kalıcılığı yönetir. [Tema menüsü](../../src/components/ThemeMenu.tsx) masaüstü ve mobil başlıkta. Sonner çözümlenen temayı izler.
- Varsayılan Sistem. Önceki sürümün kaydettiği dark tercihi bilinçli seçimden ayırt edilemez; korunur. Açık veya Sistem seçimiyle değiştirilebilir. Landing ve giriş kendi marka yüzeylerini korur.
- Chrome/Playwright, 390×844: kayıt yok + sistem açık → light. Sistem koyuya geçince dark. Açık seçimi ve yenileme → light/light. Koyu seçimi ve yenileme → dark/dark. Sistem seçimi ve işletim sistemi açık → system/light. Sonner açık bildirimi görüldü.
- [Açık dashboard](audit/uiux2/dashboard-1440-light.jpg) · [Koyu dashboard](audit/uiux2/dashboard-1440-dark.jpg) · [Mobil menü](audit/uiux2/menu-light.jpg). İlk boyama öncesi betik ve geçiş kapatma kullanıldı; video tabanlı titreme ölçümü yapılmadı. Depolama engeli, farklı tarayıcılar, eski modüllerin tamamı ve sekmeler arası eşitleme ayrıca doğrulanmalı.
