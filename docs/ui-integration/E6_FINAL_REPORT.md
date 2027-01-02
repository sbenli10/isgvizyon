# E6 | Industrial Intelligence Pro

Dal: design/industrial-pro-e6. Başlangıç: origin/main f5e950f. [Kapsam](E6_MODULE_COVERAGE.csv) · [Görseller ve regresyon](E6_VISUAL_REGRESSION_REPORT.md).

E0 ve UI Kit eşleştirmesindeki 39 rota: 38 ekran/ortak bileşen, bir MYK yönlendirmesi. Beş ek görünüm: KKD formu, EK-2, firma arşivi, profil eğitim ve evrak. Mevcut UI Kit şablonlarının yerleşim ilkeleri uygulandı. Görsel doğrulama, her ekranın iş akışının uçtan uca doğrulandığı anlamına gelmez.

- ef354e1: ortak kapsamlı CSS, risk, bulgular, denetimler, form oluşturucu ve DÖF. Mevcut KPI bileşenleri, ayrıştırılmış yükleme/hata durumları, kompakt kartlar ve filtreler. Bugün terminli kayıtlar gecikmiş görünmüyor; tarihi olmayan bulguların gösterimi ayrıldı. Mevcut yazma ve eskalasyon akışları değiştirilmedi.
- 8f44d39: olaylar, kurul, ADEP, yıllık planlar, muayene, KKD ve periyodik kontroller. Olay raporlaması açılır bölümde, sayfa sayaçları etiketli. ADEP yükleme hatası artık boş düzenleme formu açmıyor.
- 953975f: eğitim, tutanaklar, profil evrak matrisi, kütüphane, NACE, MYK ve ilanlar. Mevcut evrak arama kutusu yüklenen veride çalışıyor. Yeni API veya sunucu sorgusu yok.

## Kalite

TypeScript 0 hata; 259 başarılı, 28 atlanan entegrasyon testi. Eşzamanlı tarayıcı koşusunda tenantIsolationContracts zaman aşımı yaşadı; tek başına 4/4 ve son tam pakette geçti. Production build ve CI Quality Guard geçti. npm audit --omit=dev: 0 açık. İlk JS 626,96 → 627,01 KB (680 KB bütçe); CSS 464108 → 447832 bayt. Değişen kaynak ve betikte ESLint 54 mevcut hata, 21 uyarı; yeni hata yok. Lint temiz değil.

## Sınırlar ve açık bulgular

- Fine-Kinney hesaplayıcısı 10 × 7 × 1 için 70,0 ve Olası döndürdü. Sihirbazın mevcut sınıflandırması 70 için Önemli diyor. Sınır eşitlikleri farklı; ürün kararı gerektirir. 5x5 ve Fine-Kinney seçimleri doğrulandı. Sabit 5x5 rapor açıklaması ve mevcut satır hesapları ayrı kaldı. 5x5 rapor çıktısının uçtan uca doğrulaması yapılmadı.
- Risk listesi ve detay rotası kayıt sorgulamayan geçiş ekranlarıdır. Sahte boş kayıt iddiası kaldırıldı. Gerçek liste gerekiyorsa ayrı veri sözleşmesi gerekir.
- Profil evrak matrisi en fazla 500 belgeyi gösterir. Yüklenmeyen kayıtların yokluğu kanıtlanamaz. Firma getirme yardımcı fonksiyonunun boş sonuçta kapsamı genişleten mevcut davranışı ayrıca incelenmeli. DÖF'te eksik termin için işlem varsayılanı ve görüntülenen değer ayrı; bu fark iş kuralı incelemesi gerektirir.
- Canlı yazma, gerçek rol matrisi, sağlık verisi, dosya yükleme, tüm çıktı motorları ve tüm alt diyaloglar sınanmadı. 1.408 genişlik ölçümü tam erişilebilirlik onayı değildir.

Supabase, veritabanı, mobil, UI Kit kaynakları, route/guard ve belge üretim motorları değişmedi. E7–E9 başlamadı. Push, merge ve deployment yapılmadı.

## PR öncesi hedefli ek doğrulama

Bu bölüm yukarıdaki 5×5 doğrulama eksikliğini günceller. Güncel `origin/main` (`f5e950f`) ile E6 karşılaştırıldı. Eşikler, puan hesabı ve çıktı eşlemeleri aynı; sorunlar E6 ile başlamadı. Üretim mantığı değiştirilmedi.

### Fine-Kinney: eşik ve etiket farkları

| Kaynak | 20 | 70 | 200 | 400 | 400 üstü |
|---|---|---|---|---|---|
| `src/components/FineKinneyWizard.tsx:49` | Kabul Edilebilir | Olası | Önemli | Yüksek | KRİTİK |
| `src/components/RiskAssessmentWizard.tsx:824` | Olasi | Önemli | Yüksek | Yüksek | Çok Yüksek |
| `src/types/risk-assessment.ts:167`, `src/lib/naceRiskTransfer.ts:91` | Olası | Önemli | Yüksek | Yüksek | Çok Yüksek |
| `src/pages/Reports.tsx:98` (ayrı AI sınıflandırması) | Düşük | Önemli | Yüksek | Kritik | Kritik |

Hesaplayıcı artan sırada `<= 20, <= 70, <= 200, <= 400` kullanıyor. Sihirbaz azalan sırada `> 400, >= 200, >= 70, >= 20` kullanıyor. Dolayısıyla 10 × 1 × 7 aynı 70 puanı üretse de 20, 70 ve 200'de sınıf değişiyor. 400'de iki ekran aynı, AI farklı.

[Kinney ve Wiruth, NWC TP 5865 (1976), s. 14](https://www.safetydojo.org/files/Practical-Risk-Analysis-for-Safety-Management-Kinney-Wiruth-1976.pdf#page=14) aralıkları 20–70, 70–200, 200–400 ve 400 üzeri olarak verir. Ortak uçların hangi sınıfa ait olduğunu tek anlamlı biçimde belirtmez. Depodaki `public/assets/fine-kinney-reference.png` katı eşitsizliklerle tam sınırları dışarıda bırakır. Excel ölçeği ise açıkça 20 ≤ R < 70, 70 ≤ R < 200 ve 200 ≤ R ≤ 400 kullanır. Bu, mevcut ürün davranışına kanıttır; tek başına metodolojik onay değildir.

**Gerçek dosya içeriği, sentetik 70 puan:** Sihirbazdan indirilen PDF ve Word'de “Önemli Risk” okundu. `src/lib/riskTemplateExport.ts:390–409` önce mevcut etiketi kullanır, tanınmazsa puandan sınıflandırır. Ayrı editör akışında sentetik kayıt “Önemli” idi. Excel'de J10=70, K10=Önemli, Q10=1, R10=Kabul Edilebilir ve ölçek doğrulandı. Aynı kayıtla editörün PDF üreticisi yerel olarak çağrıldı, gönderim yapılmadı. Son sayfada “70 Olası” okundu: `src/lib/riskAssessmentPdfExport.ts:1033` üzerinden `src/types/risk-assessment.ts:198` içindeki `getRiskClassLabel` hem Önemli hem Olası sınıfını Olası yapıyor. Bu ikinci fark eşik hesabından bağımsızdır.

### 5×5: dosya üretimi başarılı, yöntem doğrulaması başarısız

Tarayıcıda 5x5 Matris seçildi, manuel satır eklendi, önlem öncesi ve sonrası değerler girildi. Rapor adımından PDF ve DOCX indirildi. Her ikisinde de O/F/Ş/R sütunları ve aşağıdaki değerler okundu. Word ayrıca Fine-Kinney ölçeğini içeriyor.

| Örnek | Sihirbazın 5×5 açıklaması (satır 411) | İki dosyada okunan |
|---|---|---|
| Önce: O=5, F=1, Ş=5 | 25, Çok Yüksek | 25, Olası Risk |
| Sonra: O=2, F=1, Ş=2 | 4, Düşük | 4, Kabul Edilebilir Risk |

Sadece F değerini 1'den 2'ye çıkarmak puanı 25'ten 50'ye yükseltti. `RiskAssessmentWizard.tsx:2255–2287` yöntem seçimine bakmadan O×F×Ş ve Fine-Kinney sınıfı kullanıyor. `buildRiskTemplatePayload` (satır 2459) yöntemi aktarmıyor. Aktif PDF/Word akışı `riskTemplateExport.ts` üzerinden çalışıyor; ayrı `riskAssessmentOfficialDocx.ts` bu indirmelerde kullanılmıyor.

**Öneri:** Önce İSG sorumlusuyla sınırların dahil olduğu aralıkları ve sınıf adlarını onaylayın. Ardından Fine-Kinney için ortak sınıflandırıcı ve kayıpsız çıktı etiketleri kullanın. 5×5 için yöntemi rapora aktarın, O×Ş ve ayrı 1–25 ölçeğini öncesi/sonrası satırlara uygulayın. Eski kayıtları otomatik yeniden sınıflandırmayın.

**Tekrar:** `node tests/uiux/risk-report.mjs` yerel Chrome, sentetik oturum ve yalnızca yerel ağ taklidiyle geçti. Hesaplayıcıda 20/70/200/400, sihirbazda her sınırın bir altı, kendisi ve bir üstü kontrol edildi. Test mevcut davranışı kaydeder; hatalı 5×5 sonucunu doğru kabul etmez. Düzeltme sonrası beklentiler onaylanan kurallara göre güncellenmeli. Dosyalar `node_modules/.risk-*` altında; genişlik taraması tekrarlanmadı.
