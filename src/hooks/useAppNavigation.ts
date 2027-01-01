import type React from "react";
import { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Brain,
  Settings,
  Shield,
  ShieldCheck,
  ShieldAlert,
  ShieldPlus,
  User,
  UserCheck,
  BookOpen,
  TrendingUp,
  Flame,
  Calendar,
  Users,
  Mail,
  Bot,
  History,
  Award,
  Briefcase,
  CalendarClock,
  MapPinned,
  HeartPulse,
  Search,
  CircleHelp,
  Inbox,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { usePlanLimits } from "@/hooks/usePlanLimits";
import { hasPlatformAdminSession } from "@/lib/platformAdminSession";

export interface MenuItem {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number | null;
  children?: MenuItem[];
}

export interface MenuGroup {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: MenuItem[];
}

export function normalizeMenuText(value: string) {
  return value.trim().toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");
}

export function useAppNavigation() {
  const { user, profile } = useAuth();
  const planAccess = usePlanLimits();
  const { hasAccess, loading, isTrialExpired, isDemoActive } = planAccess;
  const allowed = (key: string) => !loading && (!isTrialExpired || isDemoActive) && hasAccess(key).allowed;
  const canAccessOsgbModule = Boolean(profile?.organization_id && allowed("osgb.access"));
  const canAccessIsgBot = allowed("isg_bot.access");
  const canAccessCertificates = allowed("certificates.monthly");
  const canAccessBlueprint = allowed("blueprint_analyzer.access");
  const canAccessBulkCapa = allowed("bulk_capa.access");
  const canManagePlatform = Boolean(profile?.is_platform_admin && hasPlatformAdminSession());
  const [draftMeetingsCount, setDraftMeetingsCount] = useState(0);

  useEffect(() => {
    setDraftMeetingsCount(0);
    if (!user) return;
    let active = true;
    void (async () => {
      const { count, error } = await supabase.from("board_meetings")
        .select("*", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "draft");
      if (active && !error) setDraftMeetingsCount(count || 0);
    })().catch(() => { if (active) setDraftMeetingsCount(0); });
    return () => { active = false; };
  }, [user]);

  const menuGroups: MenuGroup[] = useMemo(
    () => {
      const groups: MenuGroup[] = [
        {
          label: "Yönetim",
          icon: LayoutDashboard,
          items: [
            { title: "Komuta Merkezi", url: "/dashboard", icon: LayoutDashboard, badge: null },
            { title: "Profilim", url: "/profile", icon: User, badge: null },
            canAccessIsgBot ? { title: "İSGPratik Bot", url: "/isg-bot", icon: Bot, badge: "AI" } : null,
            canAccessOsgbModule
              ? {
                  title: "OSGB Yönetimi",
                  url: "/osgb",
                  icon: Briefcase,
                  badge: "NEW",
                  children: [
                    {
                      title: "Dashboard",
                      url: "/osgb?panel=dashboard",
                      icon: LayoutDashboard,
                      badge: null,
                    },
                    {
                      title: "Personel Havuzu",
                      url: "/osgb?panel=personnel",
                      icon: Users,
                      badge: null,
                    },
                    {
                      title: "OSGB Firmaları",
                      url: "/osgb?panel=companies",
                      icon: Briefcase,
                      badge: null,
                    },
                    {
                      title: "Firma Çalışanları",
                      url: "/osgb?panel=employees",
                      icon: UserCheck,
                      badge: null,
                    },
                    {
                      title: "Firma Takip",
                      url: "/osgb?panel=tracking",
                      icon: ShieldCheck,
                      badge: null,
                    },
                    {
                      title: "Finans",
                      url: "/osgb?panel=finance",
                      icon: Briefcase,
                      badge: null,
                    },
                    {
                      title: "Personel Görevlendirme",
                      url: "/osgb?panel=assignments",
                      icon: Users,
                      badge: null,
                    },
                    {
                      title: "Firma Yetkilendir",
                      url: "/osgb?panel=authorization",
                      icon: Shield,
                      badge: null,
                    },
                    {
                      title: "Firma Ziyaretleri",
                      url: "/osgb?panel=visits",
                      icon: MapPinned,
                      badge: null,
                    },
                    {
                      title: "Müşteri Gönderimleri",
                      url: "/osgb?panel=portalUploads",
                      icon: Inbox,
                      badge: null,
                    },
                    {
                      title: "Arşiv",
                      url: "/osgb?panel=archive",
                      icon: FileText,
                      badge: null,
                    },
                    {
                      title: "Çözüm Ortağı Ağı",
                      url: "/osgb?panel=partners",
                      icon: Users,
                      badge: null,
                    },
                    {
                      title: "İSG-KATİP Senkronize",
                      url: "/osgb?panel=katip",
                      icon: ClipboardCheck,
                      badge: null,
                    },
                  ],
                }
              : null,
          ].filter((item): item is NonNullable<typeof item> => item !== null),
        },
        {
          label: "Risk Yönetimi",
          icon: ShieldAlert,
          items: [
            { title: "Risk Değerlendirme", url: "/risk-wizard", icon: TrendingUp, badge: "AI" },
            { title: "Acil Durum Planı", url: "/adep-wizard", icon: Flame, badge: null },
            { title: "ADEP Planlarım", url: "/adep-plans", icon: FileText, badge: null },
            {
              title: "Kroki Editörü",
              url: "/evacuation-editor",
              icon: MapPinned,
              badge: "NEW",
              children: [
                {
                  title: "Tahliye Kroki",
                  url: "/evacuation-editor",
                  icon: MapPinned,
                  badge: "NEW",
                },
                {
                  title: "Kroki Geçmişleri",
                  url: "/evacuation-editor/history",
                  icon: History,
                  badge: null,
                },
                {
                  title: "AI Kroki Analizi",
                  url: "/blueprint-analyzer",
                  icon: Search,
                  badge: "AI",
                },
                {
                  title: "Kroki Kullanım Rehberi",
                  url: "/blueprint-analyzer/how-to",
                  icon: CircleHelp,
                  badge: null,
                },
              ],
            },
            { title: "İş Kazası / Ramak Kala", url: "/incidents", icon: ShieldAlert, badge: "NEW" },
          ],
        },
        {
          label: "Formlar & Belgeler",
          icon: Award,
          items: [
            { title: "DÖF Oluştur", url: "/bulk-capa", icon: ShieldPlus, badge: null },
            { title: "AI Saha Analizi", url: "/reports", icon: Search, badge: "AI" },
            {
              title: "Kurul Toplantısı",
              url: "/board-meetings",
              icon: Users,
              badge: draftMeetingsCount > 0 ? draftMeetingsCount : "AI",
            },
            { title: "Atama Yazıları", url: "/assignment-letters", icon: FileText, badge: null },
            { title: "Eğitim Katılımı", url: "/egitim-katilimi", icon: Award, badge: null },
            { title: "İşbaşı Eğitim Tutanağı", url: "/isbasi-oryantasyon-egitim-tutanagi", icon: Users, badge: null },
            { title: "Tatbikat Tutanağı", url: "/acil-durum-tatbikat-tutanagi", icon: Flame, badge: null },
            { title: "Tespit ve Öneri Defteri", url: "/tespit-oneri-defteri", icon: ClipboardCheck, badge: null },
            {
              title: "Sertifika Oluştur",
              url: "/dashboard/certificates",
              icon: Award,
              badge: "NEW",
            },
            { title: "Eğitim Soruları", url: "/egitim-sorulari", icon: CircleHelp, badge: "AI" },
            { title: "KKD Formu", url: "/ppe-management?form=kkd", icon: Shield, badge: "NEW" },
            { title: "İş İzin Formu", url: "/work-instructions?form=is-izin", icon: ClipboardList, badge: null },
            { title: "Ceza ve Tebliğ Tutanağı", url: "/ceza-teblig-tutanagi", icon: ShieldAlert, badge: null },
            { title: "İş Kazası Raporu", url: "/incident-reports", icon: ShieldAlert, badge: null },
            { title: "Talimat Oluştur", url: "/work-instructions?form=talimat", icon: ClipboardList, badge: "AI" },
            { title: "Muayene Formu (EK2)", url: "/health-surveillance?form=ek2", icon: HeartPulse, badge: null },
            { title: "İSG Kütüphanesi", url: "/safety-library", icon: BookOpen, badge: null },
            {
              title: "Sertifika Geçmişi",
              url: "/dashboard/certificates/history",
              icon: History,
              badge: null,
            },
          ],
        },
        {
          label: "Operasyon Takibi",
          icon: Briefcase,
          items: [
            { title: "DÖF Yönetimi", url: "/capa", icon: ClipboardCheck, badge: null },
            { title: "Denetimler", url: "/inspections", icon: ShieldAlert, badge: null },
            {
              title: "Periyodik Kontrol",
              url: "/periodic-controls",
              icon: CalendarClock,
              badge: "NEW",
            },
            { title: "Sağlık Gözetimi", url: "/health-surveillance", icon: HeartPulse, badge: "NEW" },
            { title: "KKD Zimmet", url: "/ppe-management", icon: Shield, badge: "NEW" },
          ],
        },
        {
          label: "Planlama & Sorgulama",
          icon: Calendar,
          items: [
            { title: "Yıllık Planlar", url: "/annual-plans", icon: Calendar, badge: null },
            { title: "Yapay Zeka Raporları", url: "/document-analysis", icon: Brain, badge: "Beta" },
            { title: "NACE Kod Sorgulama", url: "/nace-query", icon: Shield, badge: "AI" },
            { title: "MYK Sorgula", url: "/myk-zorunluluk-sorgula", icon: ShieldCheck, badge: "NEW" },
            {
              title: "NACE Sektör Listesi",
              url: "/nace-query/sectors",
              icon: BookOpen,
              badge: null,
            },
          ],
        },
        {
          label: "Genel",
          icon: LayoutDashboard,
          items: [
            canManagePlatform
              ? {
                  title: "Platform Yönetimi",
                  url: "/platform-admin",
                  icon: ShieldCheck,
                  badge: "Admin",
                }
              : null,
            { title: "İş İlanları", url: "/is-ilanlari", icon: Briefcase, badge: "NEW" },
            { title: "E-posta Arşivi", url: "/email-history", icon: Mail, badge: null },
            { title: "Ayarlar", url: "/settings", icon: Settings, badge: null },
          ].filter((item): item is NonNullable<typeof item> => item !== null),
        },
      ];
      const visible = (item: MenuItem) => {
        if (item.url.startsWith("/dashboard/certificates")) return canAccessCertificates;
        if (item.url.startsWith("/blueprint-analyzer")) return canAccessBlueprint;
        return item.url !== "/bulk-capa" || canAccessBulkCapa;
      };
      return groups.map(group => ({
        ...group,
        items: group.items.filter(visible).map(item => item.children
          ? { ...item, children: item.children.filter(visible) }
          : item),
      }));
    },
    [
      canAccessCertificates,
      canAccessBlueprint,
      canAccessBulkCapa,
      canManagePlatform,
      canAccessIsgBot,
      canAccessOsgbModule,
      draftMeetingsCount,
    ],
  );

  return { groups: menuGroups, planAccess, canAccessIsgBot };
}

export function flattenMenu(groups: MenuGroup[]) {
  return groups.flatMap(group => group.items.flatMap(item =>
    [item, ...(item.children ?? [])].map(entry => ({ item: entry, group: group.label }))));
}

export function activeMenuItem(groups: MenuGroup[], pathname: string, search: string) {
  const entries = flattenMenu(groups);
  const exact = entries.find(({ item }) => item.url === pathname + search);
  if (exact) return exact;
  return entries.filter(({ item }) => !item.url.includes("?") &&
    (item.url === pathname || pathname.startsWith(item.url + "/")))
    .sort((a, b) => b.item.url.length - a.item.url.length)[0];
}
