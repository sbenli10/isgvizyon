# E6.1 | Fine-Kinney sınır kararı

**Onay kaynağı:** 2 Ocak 2027 tarihinde bu çalışma görüşmesinde kullanıcı, aşağıdaki tablonun İSG sorumlusu tarafından onaylandığını bildirdi. Bu tarih bildirimin alındığı tarihtir. Sorumlunun adı, imzalı belge ve ayrı onay tarihi paylaşılmadı.

| Risk puanı R | Onaylı sınıf |
|---|---|
| 0 < R < 20 | Kabul Edilebilir |
| 20 ≤ R < 70 | Olası |
| 70 ≤ R < 200 | Önemli |
| 200 ≤ R < 400 | Yüksek |
| R ≥ 400 | Çok Yüksek |

Bu karar önceki önerinin yerine geçer. Özellikle 400 artık Yüksek değil, Çok Yüksek. [Kinney ve Wiruth, NWC TP 5865 (1976), s. 14](https://www.safetydojo.org/files/Practical-Risk-Analysis-for-Safety-Management-Kinney-Wiruth-1976.pdf#page=14) ortak uçların aidiyetini tek anlamlı tanımlamaz; bu nedenle ürün kararı yukarıdaki açık onaya dayanır.

Yeni hesaplar için tek kaynak `src/lib/riskEngine.ts`. Sıfır, negatif ve geçersiz girdilere risk sınıfı atanmaz. Eski kayıtlar yeniden sınıflandırılmaz. Editörde çelişen satırlar incelemeye alınır; eski PDF referans görseli yerine güncel tablo üretilir. GitHub inceleme onayı bu metodoloji kararından ayrıdır.
