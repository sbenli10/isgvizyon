# Faz 4A — Mobil KKD Yönetimi

## Doğrulanmış backend sözleşmesi

Operasyonel KKD kaynağı `ppe_inventory` ve `ppe_assignments` tablolarıdır. Zimmette kullanılan çalışan kaynağı `employees`, firma kaynağı `companies` tablosudur. `ppe_zimmet_records` web tarafındaki PDF/form anlık görüntüsüdür; mobil stok işlemi bu tabloyu ikinci kez kullanım sayacına dahil etmez. Plan özelliği `ppe.count` anahtarıdır.

Faz 4A migration'ı mevcut tabloları kuruluş kapsamı, optimistic version ve teslim bağlantısı ile genişletir; teslim onayı, olay geçmişi, saha kontrolü, kanıt ve idempotency kayıtlarını ayrı tablolarda tutar. Private `ppe-evidence` bucket'ı yalnız doğrulanmış kuruluş kapsamlı yolları kabul eder.

## Mobil route'lar

- `/kkd`: sunucuda hesaplanan KKD özeti
- `/kkd/calisanlar`: dar alanlı, sunucu taraflı arama ve sayfalama
- `/kkd/calisanlar/[employeeId]`: aktif zimmetler ve değiştirilemez olay geçmişi
- `/kkd/teslim/yeni`: çok kalemli teslim sihirbazı
- `/kkd/teslimler/[deliveryId]`: teslim ve onay özeti
- `/kkd/kontrol/yeni`: saha kontrolü
- `/kkd/kontrol/[inspectionId]`: kontrol sonucu

## Güvenlik

Mobil istemci kuruluş, işlemi yapan kullanıcı, resmî zaman, stok miktarı veya durum değerini güvenlik kaynağı olarak göndermez. Mutation RPC'leri `auth.uid()`, aktif profil/üyelik, rol, firma-çalışan-ürün sahipliği, stok kilidi, seri benzersizliği, geçiş ve idempotency kontrollerini transaction içinde uygular. Fonksiyonlar sabit `search_path` kullanır; `anon` ve `public` execute yetkileri kaldırılmıştır.

Fotoğraflar yüklemeden önce JPEG'e yeniden kodlanır ve EXIF/GPS metadata'sı korunmaz. Veritabanında signed URL yerine kalıcı Storage yolu tutulur. Teslim onayı nitelikli elektronik imza değildir; kullanıcının teslim alma beyanıdır.

## Doğrulama

```sh
npm run typecheck
npm run lint
npm run test
npx expo-doctor
npx expo export --platform android --output-dir dist-phase4a
```

Kök projede ayrıca `npm run typecheck`, `npm run build`, `git diff --check` ve bağlı bir staging proje için migration dry-run çalıştırılmalıdır. Production migration otomatik uygulanmaz.

## Sınırlar

Mevcut backend'de doğrulanmış ürün marka, lot bazlı son kullanma, dijital imza/hukuki imza, periyodik scheduler veya otomatik DÖF kuralı yoktur. Mobil, doğrulanmayan bu alanları uydurmaz. Yenileme; mevcut zimmeti `replacement_due` durumuna geçirip güvenli yeni teslim oluşturarak yürütülür. Faz 4B eğitim yönetimini kapsayacaktır.
