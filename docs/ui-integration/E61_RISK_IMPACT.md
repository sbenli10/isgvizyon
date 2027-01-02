# E6.1 | Geçmiş kayıtlar için etki analizi

Bu inceleme kaynak kodu ve yerel sentetik örneklerle sınırlıdır. Canlı veri okunmadı; etkilenen kayıt sayısı bilinmiyor. Veri düzeltmesi, migration veya toplu yeniden hesaplama yok.

| Kapsam | Olası etki | İnceleme ölçütü |
|---|---|---|
| 5x5 / l_matrix, önlem öncesi ve sonrası | Önceki O×F×Ş, puanı 25'in üzerine çıkarabilir. F=1 olsa bile sınıf yanlış olabilir. | O ve Ş tam sayı 1–5 mi? Puan O×Ş mi? 1–4 Düşük, 5–9 Orta, 10–15 Yüksek, 16–25 Çok Yüksek mi? |
| Fine-Kinney | 20, 70, 200, 400 sınırlarında kaynaklar farklı; 400 üzeri adlandırma da değişiyor. | Kaynak ekran, puan, sınıf ve o tarihte onaylanan yöntem birlikte incelenmeli. |
| Eski editör PDF'leri | Önemli ve Olası aynı etikete dönüşmüş olabilir. Yüksek ve Çok Yüksek de farklı adlarla basılmış olabilir. | İmzalı belgenin sınıfını kayıtla karşılaştırın. Bu fark tek başına veri bozulması kanıtı değildir. |
| Excel, Word ve taslaklar | 5x5 başlığı ile Fine-Kinney ölçeği bir arada bulunabilir. Eski Excel son sayfasında “Kesin Risk” etiketi bulunabilir. | Tüm sayfalarda yöntem, iki aşama ve ölçek kontrol edilmeli. |
| Yöntemi eksik veya değişmiş kayıtlar | Önceki editör yöntem alanını satırları değiştirmeden güncelleyebiliyordu. | Yöntemi puandan tahmin etmeyin. Orijinal değerlendirme ve imzalı belgeyi inceleyin. |

**Onay sonrası:** Eski 400/Yüksek kayıtları yeni 400/Çok Yüksek kuralıyla uyuşmaz. Bunları da inceleyin. Fotoğraf geçmişindeki eski sınıf adları korunur.

**Öncelik:** Önce 5x5 olup puanı 25'i aşan veya 16–25 aralığında düşük sınıfta gösterilen kayıtlar. Sonra diğer uyuşmazlıklar ve eski raporlar. Yetkili İSG uzmanı incelemesi olmadan tarihsel sınıfları değiştirmeyin. Düzeltme gerekiyorsa ayrı revizyon ve yeni belge oluşturun.

Editör kayıtlı değerleri açarken yeniden hesaplamaz. Uyuşmazlıkta uyarı verir ve yeni dışa aktarımı engeller. Satır varken yöntem değiştirilemez; yeni değerlendirme gerekir. Sihirbazda yöntem değişimi yalnızca kullanıcı onayı sonrası taslağı etkiler. Geçersiz girdiler için puan boş bırakılır. Fine-Kinney hazır paketleri editörde doğrudan 5x5'e aktarılmaz.

**İlk E6.1 doğrulaması (eşik onayı öncesi):** 309 başarılı, 28 atlanan test; TypeScript, production build, npm audit --omit=dev (0 açık), CI Quality Guard (627,01 KB / 680 KB). Yerel Chrome testinde iki yöntem, taslak değişimi, sentetik satır ekleme/düzenleme, PDF/DOCX metinleri, editör PDF'si ve Excel hücreleri kontrol edildi. Canlı veritabanı, gerçek gönderim, alternatif Excel geri dönüşü ve bağımsız resmi Word şablonu uçtan uca sınanmadı.
