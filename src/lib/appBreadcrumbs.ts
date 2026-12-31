export type BreadcrumbItem = {
  label: string;
  href?: string;
};

const ROUTE_CRUMBS: Array<{ match: string; crumbs: BreadcrumbItem[] }> = [
  { match: "/dashboard/certificates/history", crumbs: [{ label: "Eğitim ve evrak", href: "/dashboard/certificates" }, { label: "Sertifika geçmişi" }] },
  { match: "/dashboard/certificates", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Sertifikalar" }] },
  { match: "/dashboard", crumbs: [{ label: "Komuta" }, { label: "Kontrol Merkezi" }] },
  { match: "/notifications", crumbs: [{ label: "Komuta" }, { label: "Bildirimler" }] },
  { match: "/isg-bot-deleted", crumbs: [{ label: "Komuta" }, { label: "İSG Bot" }, { label: "Silinen firmalar" }] },
  { match: "/isg-bot", crumbs: [{ label: "Komuta" }, { label: "İSG Bot" }] },
  { match: "/reports/guide", crumbs: [{ label: "Komuta" }, { label: "AI Saha Analizi" }, { label: "Rehber" }] },
  { match: "/reports", crumbs: [{ label: "Komuta" }, { label: "AI Saha Analizi" }] },
  { match: "/document-analysis", crumbs: [{ label: "Komuta" }, { label: "AI Belge Analizi" }] },
  { match: "/blueprint-analyzer/how-to", crumbs: [{ label: "Risk ve acil durum" }, { label: "Kroki ve Tahliye" }, { label: "Kullanım rehberi" }] },
  { match: "/blueprint-analyzer", crumbs: [{ label: "Risk ve acil durum" }, { label: "AI Kroki Analizi" }] },
  { match: "/companies", crumbs: [{ label: "Firma ve insan" }, { label: "Firma Yönetimi" }] },
  { match: "/employees", crumbs: [{ label: "Firma ve insan" }, { label: "Çalışan Yönetimi" }] },
  { match: "/health-surveillance", crumbs: [{ label: "Firma ve insan" }, { label: "Sağlık Gözetimi" }] },
  { match: "/ppe-management", crumbs: [{ label: "Firma ve insan" }, { label: "KKD Zimmet" }] },
  { match: "/risk-wizard", crumbs: [{ label: "Risk ve acil durum" }, { label: "Risk Değerlendirme" }, { label: "Risk sihirbazı" }] },
  { match: "/risk-editor", crumbs: [{ label: "Risk ve acil durum" }, { label: "Risk Değerlendirme" }, { label: "Risk editörü" }] },
  { match: "/risk-assessments", crumbs: [{ label: "Risk ve acil durum" }, { label: "Risk Değerlendirme" }] },
  { match: "/adep-wizard", crumbs: [{ label: "Risk ve acil durum" }, { label: "ADEP Planları" }, { label: "ADEP sihirbazı" }] },
  { match: "/adep-plans", crumbs: [{ label: "Risk ve acil durum" }, { label: "ADEP Planları" }] },
  { match: "/adep-list", crumbs: [{ label: "Risk ve acil durum" }, { label: "ADEP listesi" }] },
  { match: "/evacuation-editor/history", crumbs: [{ label: "Risk ve acil durum" }, { label: "Kroki ve Tahliye" }, { label: "Kroki geçmişi" }] },
  { match: "/evacuation-editor", crumbs: [{ label: "Risk ve acil durum" }, { label: "Kroki ve Tahliye" }] },
  { match: "/capa", crumbs: [{ label: "Saha ve DÖF" }, { label: "DÖF Yönetimi" }] },
  { match: "/bulk-capa/how-to", crumbs: [{ label: "Saha ve DÖF" }, { label: "Toplu DÖF" }, { label: "Rehber" }] },
  { match: "/bulk-capa", crumbs: [{ label: "Saha ve DÖF" }, { label: "Toplu DÖF" }] },
  { match: "/inspections", crumbs: [{ label: "Saha ve DÖF" }, { label: "Saha Denetimleri" }] },
  { match: "/findings", crumbs: [{ label: "Saha ve DÖF" }, { label: "Bulgular" }] },
  { match: "/incidents", crumbs: [{ label: "Saha ve DÖF" }, { label: "İş Kazası ve Ramak Kala" }] },
  { match: "/incident-reports", crumbs: [{ label: "Saha ve DÖF" }, { label: "Kaza inceleme raporu" }] },
  { match: "/periodic-controls/guide", crumbs: [{ label: "Saha ve DÖF" }, { label: "Periyodik Kontroller" }, { label: "Rehber" }] },
  { match: "/periodic-controls", crumbs: [{ label: "Saha ve DÖF" }, { label: "Periyodik Kontroller" }] },
  { match: "/egitim-katilimi", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Eğitim Katılımı" }] },
  { match: "/board-meetings/guide", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Kurul Toplantıları" }, { label: "Rehber" }] },
  { match: "/board-meetings", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Kurul Toplantıları" }] },
  { match: "/safety-library/guide", crumbs: [{ label: "Eğitim ve evrak" }, { label: "İSG Kütüphanesi" }, { label: "Rehber" }] },
  { match: "/safety-library", crumbs: [{ label: "Eğitim ve evrak" }, { label: "İSG Kütüphanesi" }] },
  { match: "/assignment-letters", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Görevlendirme yazıları" }] },
  { match: "/isbasi-oryantasyon-egitim-tutanagi", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Oryantasyon tutanağı" }] },
  { match: "/acil-durum-tatbikat-tutanagi", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Tatbikat tutanağı" }] },
  { match: "/tespit-oneri-defteri", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Tespit öneri defteri" }] },
  { match: "/ceza-teblig-tutanagi", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Ceza tebliğ tutanağı" }] },
  { match: "/egitim-sorulari", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Eğitim soruları" }] },
  { match: "/work-instructions", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Çalışma talimatları" }] },
  { match: "/annual-plans", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Yıllık planlar" }] },
  { match: "/form-builder", crumbs: [{ label: "Eğitim ve evrak" }, { label: "Form oluşturucu" }] },
  { match: "/osgb/field-visits", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Firma ziyaretleri" }] },
  { match: "/osgb/personnel", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Personel Havuzu" }] },
  { match: "/osgb/assignments", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Personel Görevlendirme" }] },
  { match: "/osgb/company-tracking", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Firma Takip" }] },
  { match: "/osgb/capacity", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Kapasite" }] },
  { match: "/osgb/alerts", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Uyarılar" }] },
  { match: "/osgb/finance", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Finans" }] },
  { match: "/osgb/documents", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Yasal evrak" }] },
  { match: "/osgb/isgkatip", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "İSG-KATİP" }] },
  { match: "/osgb/automation", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Otomasyon" }] },
  { match: "/osgb/client-portal", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Müşteri portalı" }] },
  { match: "/osgb/how-to", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "OSGB rehberi" }] },
  { match: "/osgb/batch-logs", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Batch logları" }] },
  { match: "/osgb/tasks", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Görevler" }] },
  { match: "/osgb/notes", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Notlar" }] },
  { match: "/osgb/analytics", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Analitik" }] },
  { match: "/osgb/dashboard", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi", href: "/osgb" }, { label: "Dashboard" }] },
  { match: "/osgb", crumbs: [{ label: "OSGB ve sistem" }, { label: "OSGB Yönetimi" }] },
  { match: "/nace-query/sectors", crumbs: [{ label: "OSGB ve sistem" }, { label: "NACE Sektör Listesi" }] },
  { match: "/nace-query", crumbs: [{ label: "OSGB ve sistem" }, { label: "NACE Sorgulama" }] },
  { match: "/myk-zorunluluk-sorgula", crumbs: [{ label: "OSGB ve sistem" }, { label: "MYK Sorgula" }] },
  { match: "/settings", crumbs: [{ label: "OSGB ve sistem" }, { label: "Ayarlar" }] },
  { match: "/profile", crumbs: [{ label: "Hesap" }, { label: "Profil" }] },
  { match: "/platform-admin", crumbs: [{ label: "Sistem" }, { label: "Platform Yönetimi" }] },
  { match: "/email-history", crumbs: [{ label: "Sistem" }, { label: "E-posta Arşivi" }] },
  { match: "/is-ilanlari", crumbs: [{ label: "Sistem" }, { label: "İş İlanları" }] },
  { match: "/data-privacy", crumbs: [{ label: "Hesap" }, { label: "Veri hakları" }] },
  { match: "/docs/isg-bot-setup", crumbs: [{ label: "Komuta" }, { label: "İSG Bot" }, { label: "Kurulum" }] },
];

const OSGB_PANEL_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  personnel: "Personel Havuzu",
  companies: "OSGB Firmaları",
  employees: "Firma Çalışanları",
  tracking: "Firma Takip",
  finance: "Finans",
  assignments: "Personel Görevlendirme",
  authorization: "Firma Yetkilendir",
  visits: "Firma Ziyaretleri",
  portalUploads: "Müşteri Gönderimleri",
  archive: "Arşiv",
  partners: "Çözüm Ortağı Ağı",
  katip: "İSG-KATİP Senkronize",
};

export function breadcrumbsForPath(pathname: string, search = ""): BreadcrumbItem[] {
  const path = pathname === "/" ? "/dashboard" : pathname;
  const panel = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("panel");

  if ((path === "/osgb" || path === "/osgb/") && panel && OSGB_PANEL_LABELS[panel]) {
    return [
      { label: "OSGB ve sistem" },
      { label: "OSGB Yönetimi", href: "/osgb" },
      { label: OSGB_PANEL_LABELS[panel] },
    ];
  }

  const match = ROUTE_CRUMBS
    .filter((item) => path === item.match || path.startsWith(`${item.match}/`))
    .sort((a, b) => b.match.length - a.match.length)[0];

  if (match) return match.crumbs;
  return [{ label: "İSGVizyon" }, { label: "Operasyon" }];
}
