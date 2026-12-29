# Industrial Intelligence Pro | UI/UX 2

C'nin risk önceliği, B'nin yalın yüzeyleri ve A'nın kurumsal bilgi düzeni. Uygulama mevcut iş akışlarını kullanır; prototiplerden veri veya iş mantığı alınmadı. [Token kaynağı](../../src/styles/industrial.css) HSL kanallarını mevcut Tailwind adlarına bağlar. Aşağıdaki değerler sRGB karşılıklarıdır.

| Rol | Açık | Koyu |
|---|---|---|
| background / card | #F4F6F8 / #FFFFFF | #101618 / #192124 |
| foreground / muted-foreground | #19262B / #53636B | #F3F7F8 / #B4C2C6 |
| primary / primary-foreground | #006B63 / #FFFFFF | #6BE0CB / #0A2826 |
| destructive / warning / success | #B12337 / #885000 / #176445 | #FF9DA8 / #FFD47C / #8ADDAC |
| info | #185C9B | #9ACBFF |
| border / input | #D7DFE2 / #76868E | #354448 / #839396 |
| ring / secondary | #155BC0 / #E8EFF0 | #91D7FF / #243033 |
| sidebar / sidebar-primary | #122C2C / #6BE0CB | #122C2C / #6BE0CB |

- Marka rengi işlem ve gezinme için. Tehlike sınıfı ve durumlar metin + simge + semantik ton. İş kurallarını renk sınıflarına taşımayın.
- Inter, sans-serif yedeği; yeni font yok. Başlık 24/1,3, bölüm 18/1,5, gövde ve etiket 14/1,5, yardımcı 12/1,5, sayısal 22/1,3. Mobil form alanları 16 px. KPI değerlerinde tabular-nums ve nowrap.
- [Boşluklar](../../src/styles/corporate.css) 4, 8, 12, 16, 24, 32 px. Kart 8 px, modal 12 px, açılır yüzeyler 0 8 24 px %12 siyah gölge. Düz yüzey, ince ayırıcı. Küçük simgeler 16, başlık simgeleri 20 px. Etkileşim alanı simgeden büyük.
- KPI sütun genişliği minimum 9rem veya kullanılabilir alan. Ana grid minmax(0,…) ve min-width:0. Tablo sarmalayıcısında yerel kaydırma; sayfada yatay gizleme yok. Mobil menü 768 px altında. Hareket azaltıldığında sürekli animasyonlar kapalı.
- [Kılavuz](UIUX2_COMPONENT_GUIDELINES.md) · [Tema](UIUX2_THEME_REPORT.md) · [Ölçümler](UIUX2_ACCESSIBILITY_REPORT.md).
