# E2 | Regresyon

Referans: E1 `b008d75`. E2 aynı worktree üzerinde, paket ve kilit dosyası değişmeden ölçüldü.

| Kontrol | E1 | E2 |
|---|---:|---:|
| npm run typecheck | 0 hata | 0 hata |
| npm test | 237 geçti, 28 atlandı | 245 geçti, 28 atlandı |
| npm run build | Başarılı | Başarılı |
| npm audit --omit=dev --json | 0 açık | 0 açık |
| node scripts/ci-quality-guard.mjs | Geçti | Geçti, 472 dosya |
| İlk JS (ham bayt / 1024) | 626,82 KB | 626,92 KB |
| CSS (bayt) | 467032 | 469865 |
| ESLint, aynı dosya kapsamı | 31 hata, 8 uyarı | 31 hata, 8 uyarı |

JS artışı 0,10 KB; 680 KB bütçesinde 53,08 KB kaldı. CSS artışı 2833 bayt (%0,61). Rota yükleme tanımları değiştirilmedi. Guard döngü, catchAny ve secret sayıları sıfır.

Son turda `npm test -- --maxWorkers=1`: 46 dosya geçti, 1 dosya atlandı, başarısız test yok. [Sekiz yeni test](../../src/test/sharedUi.test.tsx) ref/Slot, devre dışı durum, hata ilişkisi, karma seçim, ilerleme, rozetler, sayfalama ve dialog davranışını kapsıyor. 28 entegrasyon testi başarı sayısına dahil değil. [Tarayıcı sonuçları](E2_VISUAL_REPORT.md).

## ESLint

ESLint sıfır çıkış kodu vermedi. E1 raporundaki 10 hata ve 7 uyarı farklı bir dosya kümesine aitti. E2'de değişen dosyalar için E1 kaynakları `git show` ile aynı ESLint yapılandırmasına `--stdin --stdin-filename` üzerinden verildi. Mesaj ve kural sayıları aynı: 31 explicit-any hatası, 4 hook bağımlılığı ve 4 Fast Refresh uyarısı. Yeni hata veya uyarı saptanmadı. Mevcut teknik borç kapsam dışında tutuldu.
