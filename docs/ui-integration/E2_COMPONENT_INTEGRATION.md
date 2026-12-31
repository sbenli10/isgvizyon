# E2 | Ortak bileşenler

E0 sınıflandırması, E1 tokenları ve kitin COMPONENT_INVENTORY, COMPONENT_MAPPING, PROPS_CONTRACTS, DESIGN_SYSTEM, INTEGRATION_GUIDE ve REGRESSION_CHECKLIST belgeleri referans alındı. Mevcut uygulamadaki export ve tüketiciler esas alındı. Dosya yolları `src/components/` altındadır.

**53 karar:** 26 stil/görünüm güncellemesi, 8 mevcut sözleşme üzerinden uyarlama, 16 koruma, 3 E3 ertelemesi. A/B/C/E sütunu E0 önerisini gösterir. Uyarlama, kitin alternatif API'sini zorunlu kılmadan mevcut bileşene görünümü bağlar.

| Dosya | E0 | E2 | Referans | Karar |
|---|---|---|---|---|
| `ui/button.tsx` | B | Güncellendi | Button, buttonVariants | Mevcut varyantlar, boyut ve Slot; yeni yüzey, gölge ve hareket |
| `ui/industrial.tsx` | B | Güncellendi | IconButton, PageHeader, SectionHeader, KpiCard, durum ve risk | KPI yüzeyi, mobil IconButton, durum ve risk etiketleri |
| `ui/card.tsx` | B | Güncellendi | Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter | Kompakt iç boşluk, başlık sarma ve altlık |
| `ui/badge.tsx` | B | Güncellendi | Badge, StatusBadge, RiskBadge | Badge korunarak StatusBadge ve RiskBadge eklendi |
| `ui/input.tsx` | B | Güncellendi | Input | Native ref, invalid ve devre dışı stilleri |
| `ui/textarea.tsx` | B | Güncellendi | Textarea | Çok satırlı alan ve hata göstergesi |
| `ui/select.tsx` | C | Uyarlandı | Select | Radix seçenekleri, portal ve mobil hedefler |
| `ui/checkbox.tsx` | B | Güncellendi | Checkbox | Karışık durum için eksi simgesi |
| `ui/radio-group.tsx` | B | Güncellendi | RadioGroup | Radix grup ve seçim işareti |
| `ui/switch.tsx` | A | Güncellendi | Switch | Anahtar izi ve hareket |
| `ui/slider.tsx` | B | Güncellendi | Slider | Dizi değerli Radix kaydırıcı; iz ve tutamaç |
| `ui/separator.tsx` | A | Güncellendi | Separator | Yatay/dikey 1 px çizgi |
| `ui/avatar.tsx` | B | Güncellendi | Avatar | Mevcut görsel ve yedek metin |
| `ui/tooltip.tsx` | B | Güncellendi | Tooltip, TooltipProvider, TooltipContent, TooltipTrigger | Ortak portal ve okunabilir yüzey |
| `ui/dialog.tsx` | C | Uyarlandı | Dialog | Özel container ve returnFocusRef korundu; kart ve mobil yerleşim |
| `ui/alert-dialog.tsx` | C | Uyarlandı | ConfirmDialog | Ortak portal, iptal odağı ve kaydırılabilir içerik |
| `ui/drawer.tsx` | B | Güncellendi | Drawer | Vaul ve sürükleme korundu |
| `ui/sheet.tsx` | B | Güncellendi | Drawer | Yönler korundu, kapatma düğmesi ve yüzey güncellendi |
| `ui/dropdown-menu.tsx` | C | Uyarlandı | Dropdown | Radix alt menüler, ortak portal ve seçim görünümü |
| `ui/popover.tsx` | B | Güncellendi | Popover | Sınırlı genişlik ve katman gölgesi |
| `ui/tabs.tsx` | B | Güncellendi | Tabs | Aktif sekme, taşma ve klavye |
| `ui/breadcrumb.tsx` | B | Güncellendi | Breadcrumb | Bağlantı ve Türkçe ekran okuyucu metni |
| `ui/command.tsx` | C | Uyarlandı | CommandPalette | cmdk arama ve seçim; mevcut filtreleme |
| `ui/table.tsx` | C | Uyarlandı | DataTable | Semantik tablo ve satır seçimi; sorgu mantığı sayfada |
| `ui/pagination.tsx` | C | Uyarlandı | Pagination | Aktif sayfa görünümü; ListPagination ayrı korunuyor |
| `ui/progress.tsx` | B | Güncellendi | ProgressBar | Radix value/max ve belirsiz durum |
| `ui/calendar.tsx` | B | Güncellendi | Calendar | DayPicker günler ve seçim; native tarih alanları korunuyor |
| `ui/alert.tsx` | B | Güncellendi | Alert | Uyarı yüzeyi ve hata varyantı |
| `ui/skeleton.tsx` | A | Güncellendi | Skeleton | Azaltılmış harekette animasyon kapalı |
| `ui/sonner.tsx` | B | Güncellendi | ToastHost, notify | Sonner tek host, tema ve eylem renkleri |
| `ui/state.tsx` | B | Güncellendi | LoadingState, EmptyState, ErrorState | Yükleme, boş, hata, yeniden deneme ve başarı |
| `ui/sidebar.tsx` | B | E3 | CollapsibleSidebar | Kenar menüsü mimarisi E3 |
| `AppLayout.tsx` | C | E3 | ApplicationShell, ShellHeader | Uygulama kabuğu E3 |
| `AppSidebar.tsx` | C | E3 | CollapsibleSidebar, navigation-inventory | Menü ve yetki filtreleri E3 |
| `ui/accordion.tsx` | E | Korundu | Mevcut primitive | Açılır bölüm |
| `ui/aspect-ratio.tsx` | E | Korundu | Mevcut primitive | En boy oranı |
| `ui/carousel.tsx` | E | Korundu | Mevcut primitive | Karusel |
| `ui/chart.tsx` | B | Güncellendi | ChartCard | Grafik ipucu ve açıklama; seri ve formatlayıcılar korunuyor |
| `ui/collapsible.tsx` | E | Korundu | Mevcut primitive | Katlanır içerik |
| `ui/context-menu.tsx` | E | Korundu | Mevcut primitive | Bağlam menüsü |
| `ui/form.tsx` | C | Uyarlandı | FormLayout, FormSection, FormField, FormFooter | Controller, Slot ve hata ilişkisi; FormItem görünümü |
| `ui/hover-card.tsx` | E | Korundu | Mevcut primitive | Üzerine gelme kartı |
| `ui/input-otp.tsx` | E | Korundu | Mevcut primitive | Tek kullanımlık kod alanı |
| `ui/label.tsx` | A | Güncellendi | FormField etiketi | Etiket ve uzun metin |
| `ui/menubar.tsx` | E | Korundu | Mevcut primitive | Menü çubuğu |
| `ui/navigation-menu.tsx` | E | Korundu | Mevcut primitive | Navigasyon menüsü |
| `ui/resizable.tsx` | E | Korundu | EditorWorkspaceTemplate | Editör panel boyutlandırması |
| `ui/scroll-area.tsx` | E | Korundu | Mevcut primitive | Kaydırma alanı |
| `ui/toast.tsx` | E | Korundu | Mevcut primitive | Mevcut toast primitive |
| `ui/toaster.tsx` | E | Korundu | Mevcut primitive | Mevcut bildirim sunucusu |
| `ui/toggle.tsx` | E | Korundu | Mevcut primitive | İki durumlu düğme |
| `ui/toggle-group.tsx` | E | Korundu | Mevcut primitive | Düğme grubu |
| `ui/use-toast.ts` | E | Korundu | Mevcut primitive | Mevcut bildirim hook’u |

## İSG bileşenleri

| Kit bileşeni | Karar ve gerekçe |
|---|---|
| HazardClassBadge | Firma ekranının mevcut RiskIndicator etiketi ve tehlike sınıfı korunuyor. Ayrı sınıflandırma eklenmedi. |
| RiskSeverityIndicator | RiskIndicator metin ve ikonla mevcut tonu gösterir. |
| RiskScoreCard | Mevcut risk puanları korunuyor; yeni skor hesaplayıcı yok. |
| CAPAStatusCard | DÖF listesi ve detayında StatusBadge ve RiskBadge ayrıldı. |
| InspectionCard | Denetim ekranı için özel kart E6; ortak Card kullanımı korunuyor. |
| ComplianceScore | Dashboard mevcut değerini ve yerleşimini koruyor. Yeni ölçüm yok. |
| DocumentExpiryCard | Evrak listeleri mevcut tarihleri kullanır. Özel kart ertelendi. |
| TrainingCoverageCard | Yeni kapsam oranı çıkarılmadı. Kaynak ve payda doğrulaması gerekli. |
| CertificateCard | Mevcut sertifika akışı korundu; stüdyo ve iş kartları E7. |
| EmployeeSummaryCard | Çalışan ekranının gerçek özet verileri ve firma kartı mevcut Card, Badge ve sayı stilleriyle güncellendi. |
| CompanySummaryCard | Firma kartı ve KpiCard üzerinden mevcut veri korunuyor. |
| VisitSchedule | Mevcut ziyaret akışı korunuyor; yeni takvim eklenmedi. |
| PriorityActionList | Dashboard yerleşimi ve eylemleri korundu. |
| DocumentPreview | Dosya erişimi ve önizleme motorları korunuyor. |
| EditorToolbar | Mevcut editör araçları korunuyor; özel uyarlama E7. |
| AIAssistantPanel | Mevcut analiz ekranları korunuyor. |
| AIAnalysisResult | Sonuç sözleşmesi ve kullanıcı onayı korunuyor. |
| UsageQuotaIndicator | Kota üretimi veya yeni sayaç yok. Mevcut kota kaynaklarına bağlama E7. |

CircularProgress ve Timeline için yeni bir tüketici gereksinimi saptanmadı. Sırf katalogda bulundukları için üretim paketine eklenmediler. Mevcut grafik, ilerleme ve geçmiş görünümleri korunuyor.
