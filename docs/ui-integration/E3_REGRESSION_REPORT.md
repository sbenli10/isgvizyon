# E3 | Teknik doğrulama

| Kontrol | E2 | E3 |
|---|---:|---:|
| npm run typecheck | 0 hata | 0 hata |
| npm test -- --maxWorkers=1 | 245 geçti, 28 atlandı | 252 geçti, 28 atlandı |
| npm run build | Geçti | Geçti |
| npm audit --omit=dev --json | 0 açık | 0 açık |
| node scripts/ci-quality-guard.mjs | Geçti | Geçti, 473 dosya |
| İlk JS, ham bayt / 1024 | 626,92 KB | 626,76 KB |
| CSS, bayt | 469865 | 464422 |

İlk JS 0,16 KB azaldı. Bütçe 680 KB, kalan 53,24 KB. CSS 5443 bayt azaldı. Guard döngü, catchAny ve secret sayıları sıfır. Bağımlılıklar ve kilit dosyaları aynı. Rollup'ın Zod yorumlarına ilişkin uyarısı derlemeyi engellemedi.

[Menü testleri](../../src/test/appNavigation.test.ts) yedi yeni vaka içeriyor. Türkçe arama, iç rota seçimi, izinler, yönetici oturumu, organizasyon, plan yüklenmesi ve süresi biten deneme kontrol edildi. Son turda 47 dosya geçti, entegrasyon dosyasındaki 28 test atlandı. Atlananlar başarılı sayılmadı.

ESLint yalnızca E3'te değişen kaynak ve test dosyalarında: 0 hata, 1 mevcut Fast Refresh uyarısı (ui/sidebar.tsx, useSidebar export). E2'nin 31 hata ve 8 uyarısı başka bir dosya kümesine aitti. Yeni uyarılar menü yardımcılarının ayrı modüle taşınmasıyla giderildi. Tam depo lint temizliği yapılmadı.

[Tarayıcı sonuçları](E3_VISUAL_REPORT.md) yerel, sentetik ve ağdan izole. Sunucu yetkilendirmesi, canlı bildirimler veya gerçek tenant izolasyonu doğrulaması değildir.
