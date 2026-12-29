# Bileşen kılavuzu

[Katalog](../../tests/uiux/showcase.tsx) canlı uygulamaya bağlı değildir. Chrome kuruluysa kökte `npx playwright test --config tests/uiux/playwright.config.ts` çalıştırın. Yerel Vite ile [/tests/uiux/showcase.html](http://127.0.0.1:8080/tests/uiux/showcase.html) açılır. Mevcut Vite giriş noktası ve üretim menüsü değişmedi.

| Grup | Kullanım |
|---|---|
| [Industrial](../../src/components/ui/industrial.tsx) | PageHeader h1, SectionHeader h2; icon, title, description ve actions. KpiCard değerini değiştirmez, sayı formatı çağıranda. RiskIndicator ve StatusIndicator için tone + açık metin. |
| Button / IconButton | Mevcut variant, size, asChild ve ref korunur. Standart işlemde default, ikincilde outline. Simgede label zorunlu; firma adı ve fiil kullanın. Gönderimde disabled ve aria-busy ile metin. |
| Input, Textarea, Select, Checkbox, Switch | Kalıcı Label, id ve htmlFor. Hata durumunda aria-invalid ve aria-describedby. Checkbox ve anahtarda etiketle birlikte yeterli hedef alanı. |
| Card, Badge, Progress | Kart tek kayıt veya özet. Badge kısa durum; ilerleme çubuğuna erişilebilir ad ekleyin. |
| Table, Pagination | Tablo başlığı ve anlamlı sütun adları. Kayıt içi eyleme bağlam ekleyin. Tablo dışında yatay kaydırma yok. Sayfa değişiminde filtreyi koruyun. |
| Dialog, Drawer, Dropdown, Tabs, Tooltip | Radix/Vaul altyapısı. DialogTrigger tercih edin. Programatik açılışta DialogContent returnFocusRef ile odağı geri verin. Başlık, açıklama, Escape, Tab ve Shift+Tab kontrolü. |
| Skeleton, LoadingState, EmptyState, ErrorState, SuccessFeedback, Toast | Skeleton dekoratif; yükleme durumunu metinle duyurun. Boş durum ile hata farklı. Yeniden deneme varsa hata yanında gösterin. Sonner tema tercihini izler. |

**Örnekler:** [Açık](audit/uiux2/showcase-light.jpg) · [Koyu](audit/uiux2/showcase-dark.jpg) · [Mobil](audit/uiux2/showcase-mobile-light.jpg) · [Durumlar](audit/uiux2/states-dark.jpg) · [Tablo](audit/uiux2/table-light.jpg) · [Dialog](audit/uiux2/dialog-dark.jpg) · [Drawer](audit/uiux2/drawer-light.jpg) · [Toast](audit/uiux2/toast-light.jpg) · [Hover](audit/uiux2/hover-dark.jpg) · [Odak](audit/uiux2/focus-dark.jpg) · [Basılı](audit/uiux2/active-dark.jpg).

Örnek formlar, sayfalar ve bildirimler sentetiktir. Katalogda tema geçişi, sekmeler, durumlar ve açılır yüzeyler kullanılabilir. Her bileşenin her durumunu otomatik test etmiş sayılmamalıdır.
