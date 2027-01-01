# E2 | Bileşen sözleşmeleri

Temel ilke: Kitin görsel dili mevcut `src/components/ui` bileşenlerine uygulanır. Uygulama kendi verisini, iş kurallarını ve olayları yönetir. Yeni paket, tema sağlayıcısı, toplu kit importu veya ikinci bileşen ağacı yok.

| Alan | Korunan sözleşme ve E2 kararı |
|---|---|
| Button / IconButton | Ref, asChild tek çocuk, type, onClick, disabled, size, variant ve className korunur. IconButton label ve Tooltip'i korur. Yükleme mevcut disabled ve aria-busy ile gösterilir; Slot içine ek çocuk yerleştirilmez. |
| Input / Textarea | Native eleman ve ref değişmedi. Hata durumu aria-invalid üzerinden, açıklama aria-describedby üzerinden gelir. Yeni dış sarmalayıcı yok. |
| FormField | React Hook Form Controller, FormProvider, FormControl Slot, FormLabel, FormDescription ve FormMessage korunur. FormSection/FormFooter için mevcut Card ve Dialog parçaları kullanılır. Doğrulama veya kayıt işlevi eklenmedi. |
| Select / Combobox | Radix Trigger, Content, Item ve kontrollü değer korunur. Mevcut aramalı seçimde cmdk Command ve Popover ile çalışan yapının stilleri uyarlandı. Yeni seçenek dizisi, filtre motoru veya komut paleti yok. |
| Checkbox / RadioGroup / Switch / Slider | Radix değer ve callback sözleşmeleri korunur. Checkbox karışık durumda eksi işareti gösterir. Slider dizi değerini tek sayıya çevirmiyor. |
| DatePicker | DayPicker Calendar görünümü güncellendi. Çağıran bileşenin seçim, locale, disabled, classNames ve tarih aralığı seçenekleri korunuyor. Native tarih girdileri değiştirilmedi. |
| Card / KpiCard / MetricCard / ChartCard | Card ve alt parçalarının element türleri, KpiCard title/value/icon/subtitle, ProfileMetricCard ve Recharts yapılandırması korunuyor. Kitin trend ve hedef alanları eklenmedi. Grafik ipuçları ve açıklamalar uyarlanıyor. |
| Badge | Mevcut div ve badgeVariants korunuyor. Yeni StatusBadge tone, RiskBadge level ve mevcut metni alır. Durum ve risk ayrı; puan, eşik veya öncelik hesabı yapılmaz. |
| Table / FilterBar | Mevcut table, thead, tbody, tr, th, td ve ref'ler korunur. Seçim data-state, sıralama ve filtreler mevcut tüketiciye aittir. Kitin yerel sıralamasını veya ikinci bir tablo modelini eklemedik. |
| Pagination | PaginationLink href ve aria-current korunur. ListPagination page, pageSize, totalCount, onPageChange ve disabled kullanır. Mevcut sayfa hesabı değiştirilmedi. |
| Progress | Radix value ve max aktarılır. Görsel oran value/max ile hesaplanır. Belirsiz durumda aria-valuenow yoktur. Adım oranı risk sihirbazından gelir; risk puanı değildir. |
| Dialog / ConfirmDialog | DialogContent container, overlayClassName, returnFocusRef ve onCloseAutoFocus korunuyor. AlertDialogContent ortak portalı kullanıyor. İptal, Escape ve odak davranışı Radix'te. |
| Drawer / Sheet / Dropdown / Popover / Tooltip | Vaul ve Radix davranışları, yönler, mevcut tetikleyiciler, alt menüler, portal ve katman sırası korundu. |
| Toast ve durumlar | Sonner mevcut resolvedTheme değerini kullanır. Yeni host yok. LoadingState, EmptyState, ErrorState, SuccessFeedback ve yeniden deneme davranışı korunuyor. |

**Kapsam:** Kitteki adlar birebir yeni export anlamına gelmez. Mevcut eşdeğeri olan parçalar kullanıldı. Yeni tekil API'ler StatusBadge ve RiskBadge; bunların tüketicileri çalışan ve DÖF ekranlarıdır. Sözleşme örnekleri [sharedUi.test.tsx](../../src/test/sharedUi.test.tsx) içinde.
