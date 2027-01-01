# E5 | Kişisel veri

[recordPrivacy](../../src/lib/recordPrivacy.ts) 11 haneli kimliklerde son iki haneyi bırakır, geçersiz değerleri gizler ve hata metinlerinde 11 haneli dizileri maskeler. Firma sihirbazı çalışan satırları, aktarım önizlemesi ve çalışan detayında açık kimlik metni yerine maske kullanılır. Genel çalışan listesi artık TC alanını seçmez. Arama ve açıkça başlatılan dışa aktarma, mevcut eşleştirme ve dosya sözleşmesini korur.

Düzenleme alanlarında parola tipi kullanılır. Düzenlenebilir değer tarayıcı belleğinde ve input değerinde bulunabilir. Bu görsel maskeleme backend veri güvenliğinin veya erişim denetiminin yerine geçmez. İndirme, arama ağ isteği ve kayıt işlemlerinin kapsamı değişmedi. Tüm uygulama için log veya veri sızıntısı garantisi verilmez.

Testlerde gerçek kişi, sağlık verisi veya gerçek kimlik kullanılmadı. Geçersiz sıfır dizisi ile detay metni ve maske davranışı sınandı. Ek güvenlik için dışa aktarma yetkileri ayrı değerlendirilmeli.
