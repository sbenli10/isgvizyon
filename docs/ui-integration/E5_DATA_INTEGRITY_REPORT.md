# E5 | Sayaç kapsamları

[workspaceCompanyStats](../../src/lib/workspaceCompanyStats.ts) iki ayrı kaynak için maksimum değer kullanır. Firma sayısı, aktif yerel firma sayısı ile aynı organizasyondaki silinmemiş İSG-KATİP firma sayısının büyüğüdür. Çalışan sayısı aktif firmalara bağlı aktif çalışan sayısı, firma kartlarındaki beyan toplamı ve OSGB çalışan sayısının en büyüğüdür. Bunlar toplanmaz.

OSGB çalışan sorgusu yalnızca organization_id ile sınırlı; firma silinme durumu veya çalışan aktifliğiyle eşleşme yok. E4'teki sıfır firma ve iki çalışan örneği bu koşullarla mümkün. Canlıdaki sebep veya bu çalışanların silinmiş bir firmaya bağlı olduğu kanıtlanmadı.

- Firma listesi: is_active=true, organizasyon veya kişisel kullanıcı kapsamı, arama ve tehlike sınıfı. Üst toplam arama ve tehlike filtresinden bağımsızdır. Çalışan sayısı firma kayıtlarındaki employee_count toplamıdır; eksik değerler mevcut hesapta sıfır kabul edilir.
- Çalışanlar: görünür çalışanların aktif/pasif sayıları ve firma grupları, arama ve firma filtresine göre. Ekip seçimi satır sorgusunu daraltır. Firma adı aktif firma listesinden gelir; eşleşme yoksa “Firma bilgisi yok”. İstemci RLS'nin yerine geçmez.
- Profil ve operasyon listesi aynı sorgu değildir. Profilde boş organizasyon sonucu sonrası mevcut kullanıcı ve görünür kayıt geri dönüşleri ayrıca incelenmeli. Sayaçlarda sorgu hatası ile boş sonuç ayrılır.
- Öneri: test ortamında silinmiş/aktif firma, pasif çalışan ve eşleşmeyen ilişki sayımlarını ayrı inceleyip kapsamı ürün sahibiyle netleştirmek. E5'te hesaplama, RLS ve canlı veri değişmedi.
