# E3 | Application Shell ve navigasyon

Referans: E2 `87209fc`. UI Kit'in ApplicationShell, navigation-inventory, navigation-primitives ve entegrasyon belgeleri görsel referans olarak kullanıldı. Gerçek bağlantıların kaynağı mevcut menü ve App.tsx. Kitin demo kullanıcıları, seçimleri ve katalog kodu taşınmadı.

## E2'den ayrılan üç dosya

| Dosya | E3 sonucu |
|---|---|
| [AppLayout](../../src/components/AppLayout.tsx) | Tek içerik ağacı, 60 px minimum yükseklikte yapışkan üst çubuk, sayfa yolu, arama, tema, bildirim, hesap ve abonelik. İçerik 1680 px üst sınırla ortalanıyor. Mevcut SubscriptionBanner ve sayfa bileşenleri korunuyor. |
| [AppSidebar](../../src/components/AppSidebar.tsx) | Marka, katlanabilir gruplar, iç içe bağlantılar, aktif sayfa, Türkçe arama, favoriler, son kullanılanlar, AI/Yeni rozetleri. Dar görünümde ikon, tooltip ve alt menü popover'ı. Yıldız düğmesi bağlantıdan ayrı. |
| [ui/sidebar](../../src/components/ui/sidebar.tsx) | 264/68 px genişlik, yer ayıran masaüstü düzeni, bağımsız dikey kaydırma, Ctrl+B, mevcut kayıt anahtarları, mobil Sheet ve odak dönüşü. |

[useAppNavigation](../../src/hooks/useAppNavigation.ts) menü gruplarını, plan bilgisini ve mevcut kurul taslak sayısını birlikte sağlar. Menü, arama ve hızlı işlemler aynı listeyi kullanır. Favoriler mevcut yerel anahtarı kullanır ve görünür listeden çözülür. Son kullanılanlar yalnızca bellekte, en fazla beş hedef; kullanıcı veya organizasyon değişince menü yeniden kurulur. Kişisel veri, serbest sorgu veya dinamik kayıt kimliği geçmişe eklenmez.

## Kapsam karşılaştırması

[CSV eşleştirmesi](E3_NAVIGATION_MAPPING.csv) App.tsx satırlarını ve sorgu parametreli hedefleri ayrı gösterir. E2 ve E3 menü tanımlarında 6 grup, 58 öğe, 57 benzersiz hedef var. Kroki Editörü ve Tahliye Kroki aynı URL'yi paylaşıyor. Arama bu çifti tekilleştiriyor. 13 OSGB paneli ve 4 kroki alt öğesi korunuyor. E2'de alt menüler bağlantı sayımına dahil değildi; tarayıcıdaki açık menü DOM sayıları envanter sayısı değildir.

- 113 rota tanımı değişmedi. İç `*` yolları 246 ve 413. satırlarda NotFound, `/*` 575. satırda ProtectedShell. İki göreli NACE yolu eşleşmede normalleştirildi. Yönetici ayrı kabukta kaldı.
- OSGB için plan ve bağlı organizasyon, Platform Yönetimi için profil ve yönetici oturumu gerekiyor. Bot, toplu DÖF, AI kroki ve sertifika için mevcut feature anahtarları kullanılıyor. Plan yüklenirken veya deneme süresi bittiğinde ücretli öğeler gizleniyor; demo istisnası korunuyor. Botun yükseltme bağlantısı hesap menüsünde.
- Arama mevcut modüllere ek olarak Firmalar, Çalışanlar, Bildirimler ve Abonelik sayfalarını sunuyor. Ctrl+K/Cmd+K, oklar, Enter, Escape ve odak dönüşü mevcut Dialog ve cmdk ile çalışıyor. Arama yalnızca yerel menü metnini tarıyor.
- Organizasyon oluşturma düğmesi mevcut koşulları kullanıyor. Genel firma seçimi veya yeni organizasyon değiştirici yok. İlk firma otomatik seçilmiyor. Mevcut sayfa seçimleri değiştirilmedi.
- [NotificationBell](../../src/components/NotificationBell.tsx) mevcut useNotifications ile son beş kaydı, sayacı, yüklenme ve boş durumlarını gösteriyor. Okuma, toplu okuma, silme, hedef bağlantıları ve tam liste korundu. [ThemeMenu](../../src/components/ThemeMenu.tsx) mevcut tema sağlayıcısını kullanıyor.

Menü görünürlüğü yetkilendirme yerine geçmez. Guard, Auth, RLS, önbellek, hata sınırları ve lazy import tanımları değiştirilmedi. İşlevsiz yardım/destek ikonları taşınmadı; mevcut rehber ve yardım bağlantıları korunuyor.
