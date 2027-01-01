# E5 | Firma yönetimi

[CompanyManager](../../src/pages/CompanyManager.tsx) ve [profil sekmesi](../../src/components/profile/ProfileFeatureTabs.tsx) mevcut ortak bileşenleri kullanır. UI Kit'in DataList, RecordDetail ve FormPage şablonları yerleşim referansıdır; demo verisi ve ikinci tablo motoru yoktur.

- Başlıkta aktif portföy özeti, yeni kayıt ve toplu aktarım. Liste sayısı filtreli, üst özet portföy geneli. Tehlike sınıfları metin ve sayı ile seçilebilir. Arama ve sınıf tek işlemle temizlenir.
- Firma adı klavyeyle açılır. NACE, tehlike sınıfı, çalışan sayısı, satır işlemleri, kart görünümü ve güvenli mod korunur. Dar ekranda kart, geniş ekranda tablo seçilebilir. Tablo kendi alanında kayar.
- Sıralama ve 25 kayıtlık sayfalama sunucuda. Durum kapsamı aktif firmalar; pasif liste filtresi ve genel firma dışa aktarımı eklenmedi.
- Detayda genel bilgiler, iletişim, risk ve çalışan sekmeleri. Yeni kayıt ve düzenleme mevcut sihirbazı kullanır. Düzenleme açıkken yeni kayıt için onay gerekir. Profildeki arşivleme ve dosya işlemleri mevcut işlevlerini korur.
- Eğitim, evrak ve arşivi aynı detayda göstermek için ek veri kapsamı gerekir. Yeni sorgu eklenmedi. Silme ve arşivleme canlıda denenmedi.

[Liste](audit/e5/after/company-table-light.png) · [Detay](audit/e5/after/company-detail-mobile-light.png) · [Düzenleme](audit/e5/after/company-edit-dark.png) · [Toplu aktarım](audit/e5/after/company-import-light.png)
