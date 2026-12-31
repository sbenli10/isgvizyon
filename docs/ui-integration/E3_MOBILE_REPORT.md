# E3 | Mobil web navigasyonu

768 px altında Panel (/dashboard), Firmalar (/companies), Hızlı işlemler, DÖF (/capa) ve Menü. Hızlı işlemler menüde izinli toplu DÖF, risk, denetim, olay ve eğitim katılımı ekranlarına gider. Kayıt oluşturmadan önce mevcut ekran ve doğrulamalar çalışır. 768 px ve üzerinde masaüstü menüsü kullanılır.

Alt çubuk sayfa akışında, alt kenara yapışık. Üst çubuk, alt çubuk ve Sheet güvenli alan boşluklarını kullanıyor. Menü genişliği en fazla 344 px ve ekranın %92'si. Form alanına odaklanınca ya da görsel viewport belirgin biçimde küçülünce alt çubuk gizleniyor. Menü içindeki arama, menüyü açan düğmeyi kaldırmıyor. Modal katmanları alt çubuğun üzerinde.

## Doğrulama

- 320, 360, 390 px açık ve koyu temalar. Üst çubukta 44 px dokunma alanları. %200 kök yazı boyutunda ilk 320 px denemesinde 366 px genişlik ölçüldü. İkon hedefleri sabitlenince 320 px oldu.
- 390 px: Menü, OSGB alt grubu, kroki ve Türkçe eğitim araması, Escape ve açan düğmeye odak dönüşü, hızlı işlemler, Firmalar bağlantısı, form odağında alt çubuğun gizlenmesi, komutla DÖF'e geçiş, bildirim okuma ve hedefe geçiş.
- 390'dan 768 px'e geçişte mobil alt grup masaüstünü açık bırakmıyor. Daraltılmış masaüstü menüsünün alt bağlantıları erişilebilir.
- Gerçek telefon, ekran çentiği, fiziksel sanal klavye ve iOS Safari test edilmedi. Masaüstü Chrome'da mobil genişlik ve odak davranışı test edildi. Native mobile projesi kapsam dışı.

[Menü](audit/e3/after/light-drawer.png) · [Hızlı işlemler](audit/e3/after/dark-quick.png) · [320 px](audit/e3/after/light-320.png)
