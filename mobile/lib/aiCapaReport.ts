export type AiCapaReportItem = {
  findingDescription: string;
  riskDescription: string;
  correctiveAction: string;
  priority: string;
  assigneeName: string;
  deadline: string;
  photoDataUris?: string[];
};

export type AiCapaReportInput = {
  reportDate: string;
  preparerName: string;
  companyName: string;
  location?: string;
  hazardClass?: string;
  photoDataUri?: string;
  items: AiCapaReportItem[];
};

export function escapeReportText(value: string | null | undefined) {
  return (value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function getVerifiedLegalBasis(finding: string, risk: string, location: string) {
  const haystack = `${finding} ${risk} ${location}`.toLocaleLowerCase("tr-TR");
  if (["elektrik", "pano", "priz", "kablo"].some((term) => haystack.includes(term))) {
    return "İşyeri Bina ve Eklentileri Yönetmeliği Ek-1, Elektrik Tesislerinde Topraklamalar Yönetmeliği, 6331 Sayılı Kanun Md. 4.";
  }
  if (["yangın", "tüp", "acil durum", "parlama"].some((term) => haystack.includes(term))) {
    return "Binaların Yangından Korunması Hakkında Yönetmelik, Acil Durumlar Hakkında Yönetmelik, 6331 Sayılı Kanun Md. 11.";
  }
  if (["kimyasal", "solvent", "boya"].some((term) => haystack.includes(term))) {
    return "Kimyasal Maddelerle Çalışmalarda Sağlık ve Güvenlik Önlemleri Yönetmeliği, KKD Kullanımı Yönetmeliği.";
  }
  if (["forklift", "istif", "trafik"].some((term) => haystack.includes(term))) {
    return "İş Ekipmanlarının Kullanımında Sağlık ve Güvenlik Şartları Yönetmeliği, Güvenlik ve Sağlık İşaretleri Yönetmeliği.";
  }
  if (["yüksekte", "iskele", "merdiven"].some((term) => haystack.includes(term))) {
    return "Yapı İşlerinde İş Sağlığı ve Güvenliği Yönetmeliği, İş Ekipmanlarının Kullanımında Sağlık ve Güvenlik Şartları Yönetmeliği.";
  }
  return "6331 Sayılı İş Sağlığı ve Güvenliği Kanunu Md. 4, İş Sağlığı ve Güvenliği Risk Değerlendirmesi Yönetmeliği, İşyeri Bina ve Eklentileri Yönetmeliği.";
}

export function buildAiCapaReportHtml(input: AiCapaReportInput) {
  const area = input.location?.trim() || "Genel saha";
  const photo = input.photoDataUri
    ? `<figure><img src="${escapeReportText(input.photoDataUri)}" alt="Kaynak saha fotoğrafı"/><figcaption>Görsel Tanım — ${escapeReportText(area)}</figcaption></figure>`
    : "";
  const findings = input.items.map((item, index) => {
    const legalBasis = getVerifiedLegalBasis(item.findingDescription, item.riskDescription, area);
    return `<section class="finding">
      <h2>${index + 1}. ${escapeReportText(area.toLocaleUpperCase("tr-TR"))}</h2>
      ${item.photoDataUris?.length ? `<div class="item-photos">${item.photoDataUris.map((uri, photoIndex) => `<figure class="item-photo"><img src="${escapeReportText(uri)}" alt="${index + 1}. bulgu ${photoIndex + 1}. fotoğrafı"/><figcaption>${index + 1}. bulgu — fotoğraf ${photoIndex + 1}</figcaption></figure>`).join("")}</div>` : ""}
      <table class="finding-table">
        <thead><tr><th>TESPİT EDİLEN UYGUNSUZLUK</th><th>RİSK ANALİZİ</th><th>MEVZUAT DAYANAĞI</th><th>ÖNERİLEN DÖF (AKSİYON)</th></tr></thead>
        <tbody><tr>
          <td>${escapeReportText(item.findingDescription)}</td>
          <td>${escapeReportText(item.riskDescription)}</td>
          <td>${escapeReportText(legalBasis)}</td>
          <td><strong>${escapeReportText(item.correctiveAction)}</strong><div class="meta">Öncelik: ${escapeReportText(item.priority)}<br/>Sorumlu: ${escapeReportText(item.assigneeName || "Belirlenecek")}<br/>Termin: ${escapeReportText(item.deadline || "Belirlenecek")}</div></td>
        </tr></tbody>
      </table>
      <div class="evidence">FOTOĞRAF KANITI — ${escapeReportText(area.toLocaleUpperCase("tr-TR"))} UYGUNSUZLUKLARI</div>
    </section>`;
  }).join("");

  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><style>
    @page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#162238;margin:0;font-size:10px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}.top{display:flex;justify-content:space-between;border-bottom:1px solid #b9c2cf;padding-bottom:5px;color:#64748b;font-size:8px}.title{text-align:center;margin:22px 0 12px}.title h1{font-family:Georgia,serif;color:#29466f;font-size:18px;margin:0}.title p{font-family:Georgia,serif;font-weight:700;font-size:11px;margin:3px 0}.red-line{border-bottom:2px solid #e98b8b}.info{width:72%;margin:12px auto;border-collapse:collapse}.info td{border:1px solid #9aa7b8;padding:5px}.info td:first-child{width:30%;background:#1d3760;color:#fff;font-weight:700}.danger{color:#b91c1c;font-weight:700}figure{width:76%;margin:20px auto;border:1px solid #9aa7b8;padding:8px;text-align:center;break-inside:avoid}figure img{display:block;max-width:100%;max-height:260px;margin:auto;object-fit:contain}figcaption{font-size:8px;margin-top:6px}.item-photos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:8px 0;break-inside:avoid}.item-photos figure{width:100%;margin:0}.item-photos img{height:145px;width:100%;object-fit:contain}.finding{margin-top:20px;break-inside:avoid}.finding h2{font-family:Georgia,serif;color:#1d3760;font-size:14px;border-bottom:2px solid #1d3760;margin:0 0 7px;padding-bottom:3px}.finding-table{width:100%;border-collapse:collapse;table-layout:fixed}.finding-table th{background:#1d3760;color:#fff;border:1px solid #9aa7b8;padding:6px 4px;font-size:8px}.finding-table td{border:1px solid #9aa7b8;padding:7px 5px;vertical-align:top;overflow-wrap:anywhere}.meta{margin-top:7px;color:#475569}.evidence{font-weight:700;border-bottom:2px solid #1d3760;padding:6px 0 3px}.notice{margin-top:18px;padding:7px;border:1px solid #cbd5e1;background:#f8fafc;color:#475569;font-size:8px}
  </style></head><body>
    <div class="top"><span>İSG TESPİT VE DÖF RAPORU</span><span>${escapeReportText(input.reportDate)}</span></div>
    <div class="title"><h1>İŞ SAĞLIĞI VE GÜVENLİĞİ</h1><p>TESPİT VE DÜZELTİCİ / ÖNLEYİCİ FAALİYET (DÖF) RAPORU</p></div><div class="red-line"></div>
    <table class="info"><tbody>
      <tr><td>Rapor Tarihi</td><td>${escapeReportText(input.reportDate)}</td></tr>
      <tr><td>Hazırlayan</td><td>${escapeReportText(input.preparerName)}</td></tr>
      <tr><td>Firma</td><td>${escapeReportText(input.companyName)}</td></tr>
      <tr><td>Konu</td><td>${escapeReportText(area)} Risk Analizi</td></tr>
      ${input.hazardClass ? `<tr><td>Tehlike Sınıfı</td><td class="danger">${escapeReportText(input.hazardClass.toLocaleUpperCase("tr-TR"))}</td></tr>` : ""}
    </tbody></table>${photo}${findings}
    <p class="notice">Bu rapordaki AI önerileri kullanıcı tarafından gözden geçirilmiştir. Mevzuat dayanakları mevcut kural tabanlı eşleştirmeden alınır; nihai uygunluk değerlendirmesi yetkili kullanıcıya aittir.</p>
  </body></html>`;
}
