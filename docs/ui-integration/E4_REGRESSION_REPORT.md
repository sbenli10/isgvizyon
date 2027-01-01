# E4 | Regresyon

| Kontrol | E3 | E4 |
|---|---:|---:|
| TypeScript | 0 hata | 0 hata |
| Vitest | 252 geçti, 28 atlandı | 255 geçti, 28 atlandı |
| Production build | Geçti | Geçti |
| npm audit --omit=dev | 0 açık | 0 açık |
| Quality Guard | Geçti | Geçti, 475 dosya |
| İlk JS (bayt / 1024) | 626,76 KB | 626,83 KB |
| CSS | 464422 bayt | 463588 bayt |

680 KB sınırına 53,17 KB kaldı. Yeni bağımlılık yok. [Üç yeni test](../../src/test/operationSummary.test.ts) skorun ağırlıkları, eksik veri ve evrak tarih sınırları için. Atlanan 28 test canlı entegrasyon dosyasına ait. [Tarayıcı sonuçları](E4_VISUAL_REPORT.md).

ESLint değişen kaynak ve testlerde sıfır çıkış kodu vermedi. E3'te aynı dosyaların kaynaklarını stdin ile kontrol edince 22 hata ve 6 uyarı, E4'te 8 hata ve 6 uyarı bulundu. Mevcut explicit-any ve hook bağımlılığı bulguları. Yeni hata yok. E3 kabuk dosyalarının lint kapsamı farklıydı.
