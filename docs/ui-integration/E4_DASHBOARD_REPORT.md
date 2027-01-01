# E4 | İSG Operasyon Kontrol Merkezi

[Dashboard](../../src/pages/Dashboard.tsx) EnterpriseDashboardTemplate hiyerarşisini kullanır: başlık ve işlemler, göstergeler, öncelikler, sağ sütunda skor ve ziyaretler. Dar ekranda bölümler alt alta gelir. E2 PageHeader, SectionHeader, StatusIndicator, Card ve KpiCard kullanıldı. [Ortak göstergeler](../../src/components/OperationMetrics.tsx) içerik genişliğine göre 1, 2 veya 4 sütun oluşturur.

- Karşılama, çalışma alanı türü, tarih ve abonelik bilgisi; yeni firma ve ziyaret düğmeleri. Ziyaret kaynağı, arama, tarih, not, konum izni, kayıt ve ziyaret=1 yerine mevcut `?visit=1` açılışı korunuyor.
- Öncelikler: geciken açık OSGB görevleri, açık veya devam eden DÖF ve tarihli evrak. Görevler mevcut görev ekranına, DÖF durum filtreli listeye, evrak profil sekmesine gider. Birleşik görev modeli ve yeni mutation yok.
- Uyum skorunun mevcut ağırlıkları ve 40/70 sınırları korundu. Çember oranı gerçeğe bağlı, metin ve durum etiketi mevcut. Veri eksikse skor yok.
- Önceki grafik farklı türdeki toplamları dönemsel trend gibi çiziyordu. Dönem serisi yok; değerler ayrı kartlarda. Risk sayısı önem derecesi değil, eğitim sayısı kapsam oranı değil. Kurgu risk matrisi, tahmin veya yeni eşik yok.
- Sekiz mevcut hızlı erişim hedefi korundu. Duyuruların sekiz başlığı ve tarihi aynı. Önceki duyuru düğmelerinin işlem işleyicisi yoktu; artık liste. Son firmalarda çalışan sayısından türetilen doluluk yerine kayıtlı çalışan sayısı gösteriliyor.

Mevcut hedefler arasında `/settings?tab=organization` var ancak Settings yalnızca general, security, billing değerlerini okuyor. Davet bağlantısının doğru bölüme ulaşması ayrıca incelenmeli. Yardım Merkezi ve Chrome Store aynı bot rehberine gidiyor. Bu aşamada hedefler değiştirilmedi.
