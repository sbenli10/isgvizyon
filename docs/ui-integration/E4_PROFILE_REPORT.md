# E4 | Profil

[Profil](../../src/pages/Profile.tsx) başlığında avatar, ad, rol, çalışma alanı türü, üyelik, hesap ayarları ve mevcut demo akışı yer alıyor. Organizasyon adı mevcut profil kaynağında bulunmadığından ek sorgu veya örnek isim yok.

[Profil navigasyonu](../../src/components/profile/ProfileTabs.tsx) geniş ekranda dikey, dar ekranda yerel seçici. Mevcut 12 değer: overview, companies, employees, trainings, documents, follow, archive, risks, reports, visits, subscription, settings. Genel bakışta tab parametresi kaldırılır; diğer parametreler korunur. Mevcut replace davranışı sürüyor.

[Genel bakış](../../src/components/profile/ProfileOverview.tsx) ayrı bileşene taşındı. Sekiz nötr kart doğrudan mevcut modüllere bağlanıyor. Tekrarlanan kritik işler paneli yerine son firmalar ve ada göre ilk beş çalışan gösteriliyor. Çalışanlar son eklenme sırasına göreymiş gibi sunulmuyor. Şehir bilgisi üretilmiş firma tipinde olmadığından özet sorgusuna eklenmedi.

Firma ve çalışan yönetimindeki tablolar, formlar ve kayıt işlemleri E5 kapsamındadır. Burada yalnızca ortak yerleşim değişti. Demo başlatma ve gerçek kullanıcı kayıt işlemleri denenmedi.
