# E1 | Tasarım tokenları

Industrial Teal, mevcut uygulamanın varsayılan markasıdır. Kitin `src/styles/tokens.css`, `src/tokens/design-tokens.ts`, `docs/CSS_TOKEN_MAPPING.md` ve `docs/DESIGN_SYSTEM.md` dosyaları referans alındı. Tek kaynak uygulamadaki [industrial.css](../../src/styles/industrial.css); [corporate.css](../../src/styles/corporate.css) eski adları korur. Kitin CSS dosyaları, katalog, React sağlayıcısı ve marka seçimi uygulamaya alınmadı.

## Renkler

Değerler HSL kanallarıdır. Tailwind'in alfa destekli sınıfları için `hsl(var(--primary) / 0.8)` biçimi geçerlidir. Aşağıdaki temel renkler tarayıcıda ölçülen RGB karşılıklarıdır.

| Kullanım | CSS | Açık | Koyu |
|---|---|---|---|
| Marka ve ana eylem | primary | #006B63 | #6BE0CB |
| Ana eylem metni | primary-foreground | #FFFFFF | #0A2826 |
| Sayfa | background | #F4F6F8 | #101618 |
| Kart | card, surface | #FFFFFF | #192124 |
| Menü | sidebar, sidebar-background | #122C2C | #0E2222 |
| Metin | foreground | #19262B | #F3F7F8 |
| Yardımcı metin | muted-foreground | #53636B | #B4C2C6 |
| Dekoratif çizgi | border | #D7DFE2 | #354448 |
| Form sınırı | input | #76868E | #839396 |
| Odak | ring | #007A71 | #6BE0CB |
| Başarı | success | #176445 | #8ADDAC |
| Uyarı | warning | #885000 | #FFD47C |
| Hata | destructive | #B12337 | #FF9DA8 |
| Bilgi | info | #185C9B | #9ACBFF |
| Yüksek risk | risk-high | #AD440B | #FCB27D |

- `surface-subtle`, `surface-elevated`, `primary-subtle` ve dört durumun `-subtle` yüzeyleri temaya göre değişir. `-foreground` doygun zemin üstündeki metindir. `card-foreground`, `popover`, `secondary`, `muted` ve `accent` eski sözleşmelerini korur.
- `risk-low`, `risk-medium` ve `risk-critical` sırasıyla success, warning ve destructive renklerine bağlıdır. `RiskIndicator` yalnız görsel sınıf alır; mevcut tehlike sınıfı, etiket ve hesaplama kuralları değişmez. `risk-high` yeni renk seçeneğidir, yeni eşik değildir.
- Kitin daha soluk input kenarları yerine mevcut yüksek kontrastlı kenarlar korundu. Menü için ayrı metin, vurgu, kenar, odak ve yardımcı renkleri var.
- [Tailwind](../../tailwind.config.ts) mevcut renk adlarını korur. Örnek: `bg-surface-elevated`, `text-risk-high`, `bg-primary-subtle`, `text-sidebar-muted`, `duration-fast`, `ease-standard`, `z-modal`. Kullanılmayan sınıflar zorla üretilmez.

## Ölçekler

| Alan | Değer | Kullanım ve uyumluluk |
|---|---|---|
| Tipografi | Inter, sistem yedekleri; başlık 24/1.28, bölüm 18/1.4, gövde 14/1.5, açıklama 12/1.45 | rem tabanlı. Mevcut font yükleme ve Türkçe içerik korunur. |
| Sayısal | 22/1.3, tabular-nums | Dar kartlar için UI/UX 2 boyutu. KPI, tablo ve sayısal/tarih alanları. |
| Spacing | 4, 8, 12, 16, 20, 24, 32, 40, 48 px | `--space-1…12` seçili basamaklar. Eski `--corp-space-5/6` 24/32 olarak kalır. |
| Kenar | 6, 8, 10, 12 px | `--radius-sm/md/lg/xl`. Eski Tailwind `rounded-lg` ve `--radius` 8 px kalır. |
| Gölge | xs, sm, md, lg, overlay | Temaya özgü `--shadow-*`; eski kurumsal ve UI gölge adları bunlara bağlı. |
| Odak | 2 px çizgi, 2 px aralık | focus-visible ve menüye özel ring. |
| Hareket | 120/180/280 ms, standard easing | Azaltılmış harekette üçü de 0 ms. Mevcut CSS animasyon koruması devam eder. |
| Katman | base 0, sticky 20, header 40, sidebar 50, dropdown 60, modal 70, toast 80 | Yeni adlar kullanılabilir. Mevcut portal ve sabit katman sırası değiştirilmedi. |
| İkon | 14/16/18/20/24 px | `--icon-xs…xl`; durum ve sayfa başlıkları bağlı. |
| Kontrol | 32/36/40/44 px | `--control-sm/md/lg/touch`; pilot düğmeler ve mobil hedefler bağlı. |
| Genişlik | 390/768/1024/1280 px | Gutter 12/16/16/20/24 px. Mevcut Tailwind ekran sınırları ve menü ölçüleri korunur. |

Boyutlar 16 px kök yazı boyutundaki karşılıklardır. Yeni tokenların tüm eski sayfalara zorla uygulanması E1 kapsamında değildir.
