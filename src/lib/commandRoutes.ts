export type CommandRoute = {
  path: string;
  label: string;
  group: string;
  requiresOsgb?: boolean;
  requiresIsgBot?: boolean;
  requiresPlatformAdmin?: boolean;
};

export const COMMAND_ROUTES: CommandRoute[] = [
  { path: "/dashboard", label: "Kontrol Merkezi", group: "Komuta" },
  { path: "/notifications", label: "Bildirimler", group: "Komuta" },
  { path: "/profile", label: "Profil", group: "Komuta" },
  { path: "/isg-bot", label: "İSG Bot", group: "Komuta" },
  { path: "/reports", label: "AI Saha Analizi", group: "Komuta" },
  { path: "/document-analysis", label: "AI Belge Analizi", group: "Komuta" },
  { path: "/companies", label: "Firma Yönetimi", group: "Firma ve insan" },
  { path: "/employees", label: "Çalışan Yönetimi", group: "Firma ve insan" },
  { path: "/health-surveillance", label: "Sağlık Gözetimi", group: "Firma ve insan" },
  { path: "/ppe-management", label: "KKD Zimmet", group: "Firma ve insan" },
  { path: "/risk-wizard", label: "Risk Değerlendirme", group: "Risk ve acil durum" },
  { path: "/risk-assessments", label: "Risk kayıtları", group: "Risk ve acil durum" },
  { path: "/adep-wizard", label: "Acil Durum Planı", group: "Risk ve acil durum" },
  { path: "/adep-plans", label: "ADEP Planları", group: "Risk ve acil durum" },
  { path: "/evacuation-editor", label: "Kroki ve Tahliye", group: "Risk ve acil durum" },
  { path: "/blueprint-analyzer", label: "AI Kroki Analizi", group: "Risk ve acil durum" },
  { path: "/capa", label: "DÖF Yönetimi", group: "Saha ve DÖF" },
  { path: "/bulk-capa", label: "Toplu DÖF", group: "Saha ve DÖF" },
  { path: "/inspections", label: "Saha Denetimleri", group: "Saha ve DÖF" },
  { path: "/findings", label: "Bulgular", group: "Saha ve DÖF" },
  { path: "/incidents", label: "İş Kazası ve Ramak Kala", group: "Saha ve DÖF" },
  { path: "/incident-reports", label: "İş Kazası Raporu", group: "Saha ve DÖF" },
  { path: "/periodic-controls", label: "Periyodik Kontroller", group: "Saha ve DÖF" },
  { path: "/egitim-katilimi", label: "Eğitim Katılımı", group: "Eğitim ve evrak" },
  { path: "/dashboard/certificates", label: "Sertifikalar", group: "Eğitim ve evrak" },
  { path: "/board-meetings", label: "Kurul Toplantıları", group: "Eğitim ve evrak" },
  { path: "/safety-library", label: "İSG Kütüphanesi", group: "Eğitim ve evrak" },
  { path: "/assignment-letters", label: "Atama Yazıları", group: "Eğitim ve evrak" },
  { path: "/work-instructions", label: "Çalışma talimatları", group: "Eğitim ve evrak" },
  { path: "/annual-plans", label: "Yıllık Planlar", group: "Eğitim ve evrak" },
  { path: "/osgb", label: "OSGB Yönetimi", group: "OSGB ve sistem", requiresOsgb: true },
  { path: "/osgb?panel=personnel", label: "OSGB Personel Havuzu", group: "OSGB ve sistem", requiresOsgb: true },
  { path: "/osgb?panel=finance", label: "OSGB Finans", group: "OSGB ve sistem", requiresOsgb: true },
  { path: "/osgb?panel=visits", label: "OSGB Firma Ziyaretleri", group: "OSGB ve sistem", requiresOsgb: true },
  { path: "/nace-query", label: "NACE Kod Sorgulama", group: "OSGB ve sistem" },
  { path: "/myk-zorunluluk-sorgula", label: "MYK Sorgula", group: "OSGB ve sistem" },
  { path: "/settings", label: "Ayarlar", group: "OSGB ve sistem" },
  { path: "/email-history", label: "E-posta Arşivi", group: "OSGB ve sistem" },
  { path: "/is-ilanlari", label: "İş İlanları", group: "OSGB ve sistem" },
  { path: "/platform-admin", label: "Platform Yönetimi", group: "OSGB ve sistem", requiresPlatformAdmin: true },
];

export function visibleCommandRoutes(options: {
  canAccessOsgb: boolean;
  canAccessIsgBot?: boolean;
  canManagePlatform: boolean;
}): CommandRoute[] {
  return COMMAND_ROUTES.filter((route) => {
    if (route.requiresOsgb && !options.canAccessOsgb) return false;
    if (route.requiresPlatformAdmin && !options.canManagePlatform) return false;
    return true;
  });
}
