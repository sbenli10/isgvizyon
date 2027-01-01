# E4 | Veri kapsamı

Canlı veritabanına bağlanılmadı. Bulgular kaynak kodu ve izole sentetik verilerden geliyor. [Ortak sayaç](../../src/lib/workspaceCompanyStats.ts) ve [dashboard](../../src/pages/Dashboard.tsx) aynı mevcut maksimum yöntemini kullanıyor; farklı kaynakların toplamı alınmıyor.

| Gösterge | Kaynak ve sınır |
|---|---|
| Firma | companies.is_active=true, organizasyon veya kullanıcı; OSGB isgkatip_companies.org_id ve is_deleted=false. Dashboard ayrıca aktif atamaları kullanır. |
| Çalışan | Aktif firmalara bağlı aktif employees, firma employee_count toplamı ve organizasyonun osgb_company_employees sayısının en büyüğü. Profil ayrıca RLS ile görünür aktif çalışan sayısını karşılaştırır. |
| DÖF | Kullanıcının capa_records kayıtları. Dashboard Açık ve Devam Ediyor durumlarını sayar. Profil bütün kayıtları sayar. Denetim bulguları bu sayıya eklenmez. |
| Evrak | Kullanıcının company_documents kayıtları. Geçmiş valid_until süresi dolmuş, bugün dahil 30 gün yaklaşan. Tarihsiz kayıtlar yalnızca toplamda. |
| Risk ve eğitim | saved_risk_items ve trainings kullanıcı sayıları. Risk sınıfları veya eğitim kapsamı türetilmiyor. |
| OSGB | Yalnızca OSGB erişimi ve organizasyon varsa mevcut listOsgbTasksWorkspace, yönetilen firma veya firma bağı olmayan görevler. |
| Ziyaret | Kullanıcı, bugünün tarihi veya ziyaret tarihi yoksa sonraki tarih. En fazla 20 kayıt, ilk 5 görünür. |

**Farkın yeniden üretimi:** Sıfır aktif firma ve iki OSGB çalışanı ile iki ekranda da kapsam uyarısı görüldü. OSGB çalışan sayımı silinmemiş firmalara bağlanmıyor ve aktiflik filtresi içermiyor. Profil çalışan sorgusu firma kimlikleriyle sınırlandırılmıyor. Ayrıca firma özet sayıları gerçek çalışan satırlarından farklı olabilir. Bunlar olası nedenlerdir, canlı kayıt hatası kanıtı değildir.

Eski profil genel bakışındaki boş sonuç sonrası kapsamı genişleten firma sorgusu yerine doğrudan kapsamlı ilk beş firma kullanıldı. Yönetim sekmeleri değiştirilmedi. Üretilmiş tiplerde bazı firma alanları güncel değil. Şema doğrulaması gerekir.

Bilinmeyen sonuçlar sıfır yerine çizgi ve hata metniyle görünür. Evrak sayımının yerini dar kolonlu sayfalı okuma aldı; DÖF ve OSGB için ek okuma var. Büyük veri hacminde bu sorguların maliyeti ölçülmeli. Profilde liste okumaları beş satırla sınırlandı. Backend, RLS ve cache altyapısı değiştirilmedi.
