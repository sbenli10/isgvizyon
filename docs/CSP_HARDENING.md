# CSP sertleştirme (Phase 2.2)

## Önce

`script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:`
`style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`

## Sonra

`script-src 'self' blob:`
`style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`

## `unsafe-eval` neden kaldırıldı?

Üretim paketinde uygulama kodu `eval` kullanmıyor. `index.html` yalnızca harici `theme-boot.js` ve Vite modül girişini yüklüyor. PDF.js çağrıları zaten `isEvalSupported: false` kullanıyor. Risk editöründeki `lodash` `debounce` içe aktarımı, `Function("return this")` çalıştıran paketi yüklememek için yerel `src/lib/debounce.ts` ile değiştirildi. Mammoth/lodash parçası sıkı CSP altında yüklenebildi. PDF.js worker `worker-src 'self' blob:` ile çalışır. Bu yüzden `unsafe-eval` kaldırıldı.

## `script-src` içindeki `unsafe-inline` neden kaldırıldı?

Sayfada satır içi script kalmadı. Tema başlatma `public/theme-boot.js` dosyasına taşınmış durumda. Hash eklemek gerekmedi çünkü inline script yok.

## `style-src 'unsafe-inline'` neden duruyor?

Bu bir uyumluluk kaçağı değil, mevcut UI yığınının teknik gereksinimi:

1. Radix UI konumlandırma ve Presence katmanları çalışma anında `style="..."` yazar.
2. Recharts / D3 grafik öğeleri SVG ve kapsayıcı stillerini inline üretir.
3. Tailwind yardımcı sınıfları derlenmiş CSS dosyasında olsa da bazı bileşenler `element.style` ile ölçü, transform ve görünürlük günceller.
4. `public/theme-boot.js` FOUC önlemek için `document.documentElement.style.colorScheme` atar.

Nonce veya hash ile tüm Radix/Recharts runtime stillerini kapsamak bu sürümde güvenilir değil. `style-src` için `unsafe-inline` bırakıldı; `script-src` sıkılaştırıldı. Politika gevşetilmedi.
