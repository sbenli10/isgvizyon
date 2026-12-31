# E1 | Tema davranışı

## Tek tema kaynağı

[App.tsx](../../src/App.tsx) mevcut next-themes sağlayıcısını sınıf tabanlı, `defaultTheme="system"`, `enableSystem` ve `storageKey="denetron-theme"` ile kullanıyor. [theme-boot.js](../../public/theme-boot.js) ilk boyama öncesi kayıtlı seçimi veya sistem tercihini çözüyor. [ThemeMenu](../../src/components/ThemeMenu.tsx) ve Sonner aynı sağlayıcıyı kullanıyor. Bu sözleşmeler değişmedi. İkinci sağlayıcı veya marka anahtarı eklenmedi.

## Bulgular ve düzeltmeler

- Önce: Açık tema sınıfı doğruydu, ancak `index.css` içindeki genel `html, body { color-scheme: dark; }` kuralı yerel form kontrollerini koyu tutuyordu. Sonra: body, kökün çözümlenmiş renk düzenini devralıyor. Giriş sayfasına özgü kurallara dokunulmadı.
- Koyu menü artık #0E2222. Açık menü #122C2C. Marka renkleri korunuyor. Profilde genel eski sınıfların açık zemine beyaz metin taşıdığı sekmeler, özet değerler ve sayaçlar semantik renk kullanıyor.
- Oturum doğrulama ve sayfa yükleme yer tutucuları sabit koyu renkler yerine arka plan, kart ve ikincil yüzey tokenları kullanıyor. Yönlendirme ve oturum mantığında değişiklik yok.

## Tarayıcı doğrulaması

Yerel Chrome ve Playwright, ayrı tarayıcı bağlamlarında ters sistem tercihiyle açık ve koyu seçimleri sınadı. İlk renkli body karesinde açık #F4F6F8 ve koyu #101618 gözlendi. Yenilemede sınıf ve kayıtlı tercih korundu. Menüden Sistem seçilince işletim sistemi rengi izlendi; renk değişimi ve tekrar yükleme kontrol edildi. Açık ve koyu formlarda yerel `color-scheme` artık temayla eşleşiyor.

Bu ölçüm ilk renkli kareyi örnekler; tüm cihazlar ve ağ gecikmeleri için parlamama garantisi değildir. Giriş ekranı, kullanıcı ayarları ve gerçek Auth akışları bu pilot denetimin dışında.
