import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Archive,
  Building2,
  ClipboardList,
  CreditCard,
  FileText,
  GraduationCap,
  LayoutGrid,
  MapPin,
  Settings,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { StatusIndicator } from "@/components/ui/industrial";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ProfileTabs, type ProfileTab, type ProfileTabConfig } from "@/components/profile/ProfileTabs";
import { ProfileOverview } from "@/components/profile/ProfileOverview";
import { ProfileCompaniesTab } from "@/components/profile/ProfileCompaniesTab";
import { ProfileEmployeesTab } from "@/components/profile/ProfileEmployeesTab";
import { ProfileTrainingsTab } from "@/components/profile/ProfileTrainingsTab";
import { ProfileDocumentsTab } from "@/components/profile/ProfileDocumentsTab";
import { ProfileCompanyFollowTab } from "@/components/profile/ProfileCompanyFollowTab";
import { ProfileArchiveTab } from "@/components/profile/ProfileArchiveTab";
import { ProfileRisksTab } from "@/components/profile/ProfileRisksTab";
import { ProfileReportsTab } from "@/components/profile/ProfileReportsTab";
import { ProfileVisitsTab } from "@/components/profile/ProfileVisitsTab";
import { ProfileSubscriptionTab } from "@/components/profile/ProfileSubscriptionTab";
import { ProfileSettingsTab } from "@/components/profile/ProfileSettingsTab";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";
import { startOsgbDemoSubscription } from "@/lib/demoSubscription";
import { supabase } from "@/integrations/supabase/client";
import { getUserFacingErrorDescription } from "@/lib/userFacingError";

const PROFILE_TABS: ProfileTabConfig[] = [
  { id: "overview", label: "Genel Bakış", icon: LayoutGrid },
  { id: "companies", label: "Firmalar", icon: Building2 },
  { id: "employees", label: "Çalışanlar", icon: Users },
  { id: "trainings", label: "Eğitmenler", icon: GraduationCap },
  { id: "documents", label: "Evrak Takip", icon: FileText },
  { id: "follow", label: "Firma Takip", icon: ShieldCheck },
  { id: "archive", label: "Arşiv", icon: Archive },
  { id: "risks", label: "Risklerim", icon: TriangleAlert },
  { id: "reports", label: "Raporlar", icon: ClipboardList },
  { id: "visits", label: "Firma Ziyaretleri", icon: MapPin },
  { id: "subscription", label: "Abonelik", icon: CreditCard },
  { id: "settings", label: "Ayarlar", icon: Settings },
];

const tabIds = new Set(PROFILE_TABS.map((tab) => tab.id));

export default function Profile() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { plan, status, loading: subscriptionLoading, demoState, isPaidSubscriptionActive, refetch: refetchSubscription } = useSubscription();
  const demoTrigger = useRef<HTMLButtonElement>(null);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [startingDemo, setStartingDemo] = useState(false);
  const [demoDurationDays, setDemoDurationDays] = useState(30);
  const activeTab = useMemo<ProfileTab>(() => {
    const tab = searchParams.get("tab") as ProfileTab | null;
    return tab && tabIds.has(tab) ? tab : "overview";
  }, [searchParams]);

  const demoButtonLabel = useMemo(() => {
    if (startingDemo) {
      return "Başlatılıyor...";
    }

    if (demoState.isActive) {
      return `Demo Aktif • ${demoState.daysLeft} gün kaldı`;
    }

    if (demoState.hasDemo && demoState.hasExpired) {
      return "Demo Süresi Doldu";
    }

    return `${demoDurationDays} Günlük Demo Üyelik Başlat`;
  }, [demoDurationDays, demoState.daysLeft, demoState.hasDemo, demoState.hasExpired, demoState.isActive, startingDemo]);

  useEffect(() => {
    let isMounted = true;

    async function loadDemoDuration() {
      const { data, error } = await (supabase as any)
        .from("platform_runtime_settings")
        .select("setting_value")
        .eq("setting_key", "osgb_demo")
        .maybeSingle();

      if (error || !isMounted) return;

      const value = (data?.setting_value && typeof data.setting_value === "object" ? data.setting_value : {}) as Record<string, unknown>;
      const duration = Number(value.duration_days ?? 30);
      if (Number.isFinite(duration) && duration > 0) {
        setDemoDurationDays(Math.round(duration));
      }
    }

    void loadDemoDuration();
    return () => {
      isMounted = false;
    };
  }, []);

  const showDemoStartButton = !subscriptionLoading && !isPaidSubscriptionActive && !demoState.hasDemo;
  const showDemoStatusBadge = !subscriptionLoading && !isPaidSubscriptionActive && demoState.hasDemo;
  const showDemoControl = showDemoStartButton || showDemoStatusBadge;

  const handleConfirmStartDemo = async () => {
    if (!user) {
      toast.error("Demo üyelik başlatmak için giriş yapmalısınız.");
      return;
    }

    if (isPaidSubscriptionActive || demoState.hasDemo) {
      toast.error("Aktif üyeliği olan veya daha önce demo kullanmış kullanıcı demo başlatamaz.");
      setConfirmDemoOpen(false);
      return;
    }

    setStartingDemo(true);
    try {
      await startOsgbDemoSubscription(user.id, profile?.organization_id ?? null);
      await refetchSubscription();
      toast.success(`Demo üyeliğiniz başlatıldı. ${demoDurationDays} gün boyunca tüm özellikleri kullanabilirsiniz.`);
      setConfirmDemoOpen(false);
    } catch (error) {
      const message = getUserFacingErrorDescription(error);
      toast.error(message);
    } finally {
      setStartingDemo(false);
    }
  };

  const handleTabChange = (tab: ProfileTab) => {
    const nextParams = new URLSearchParams(searchParams);
    if (tab === "overview") nextParams.delete("tab");
    else nextParams.set("tab", tab);
    setSearchParams(nextParams, { replace: true });
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case "companies":
        return <ProfileCompaniesTab />;
      case "employees":
        return <ProfileEmployeesTab />;
      case "trainings":
        return <ProfileTrainingsTab />;
      case "documents":
        return <ProfileDocumentsTab />;
      case "follow":
        return <ProfileCompanyFollowTab />;
      case "archive":
        return <ProfileArchiveTab />;
      case "risks":
        return <ProfileRisksTab />;
      case "reports":
        return <ProfileReportsTab />;
      case "visits":
        return <ProfileVisitsTab />;
      case "subscription":
        return <ProfileSubscriptionTab />;
      case "settings":
        return <ProfileSettingsTab />;
      default:
        return <ProfileOverview />;
    }
  };

  const profileName = profile?.full_name || user?.email?.split("@")[0] || "İSGVizyon kullanıcısı";
  const planLabel = subscriptionLoading ? "Yükleniyor…" : demoState.isActive ? "OSGB Demo" :
    isPaidSubscriptionActive ? (plan === "osgb" ? "OSGB aktif" : "Premium aktif") :
    status === "past_due" ? "Ödeme bekleniyor" : status === "trial" ? "Deneme" : "Standart erişim";
  const workspaceLabel = profile?.organization_id ? "Organizasyon bağlı" : "Kişisel çalışma alanı";
  const roles: Record<string, string> = { admin: "Yönetici", inspector: "Denetçi", viewer: "Görüntüleyici", staff: "Personel", user: "Kullanıcı", owner: "Sahip" };

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="size-[48px] shrink-0">
            <AvatarImage src={profile?.avatar_url || user?.user_metadata?.avatar_url} alt="" />
            <AvatarFallback className="bg-primary-subtle font-semibold text-primary">{profileName.slice(0, 2).toLocaleUpperCase("tr-TR")}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h1>{profileName}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{roles[profile?.role ?? ""] || profile?.role || "Kullanıcı"} · {workspaceLabel}</p>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StatusIndicator tone={isPaidSubscriptionActive || demoState.isActive ? "success" : "info"}>{planLabel}</StatusIndicator>
          <Button variant="outline" className="h-auto whitespace-normal" onClick={() => handleTabChange("settings")}><Settings />Hesap ayarları</Button>
          {showDemoControl && <Button ref={demoTrigger} type="button" disabled={!showDemoStartButton || startingDemo || !user}
            onClick={() => setConfirmDemoOpen(true)} className="h-auto whitespace-normal" variant="outline">
            <Sparkles />{demoButtonLabel}
          </Button>}
        </div>
      </header>
      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[12rem_minmax(0,1fr)]">
        <ProfileTabs tabs={PROFILE_TABS} activeTab={activeTab} onChange={handleTabChange} />
        <section className="min-w-0" aria-label={PROFILE_TABS.find(tab => tab.id === activeTab)?.label}>
          {renderActiveTab()}
        </section>
      </div>

      <Dialog open={confirmDemoOpen} onOpenChange={setConfirmDemoOpen}>
        <DialogContent returnFocusRef={demoTrigger} className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{demoDurationDays} Günlük OSGB Demo Üyeliği Başlatılsın mı?</DialogTitle>
            <DialogDescription>
              Demo süresince OSGB modülü ve platform özelliklerini {demoDurationDays} gün boyunca kullanabilirsiniz. Bu hak yalnızca bir kez kullanılabilir.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={startingDemo}
              onClick={() => setConfirmDemoOpen(false)}

            >
              İptal
            </Button>
            <Button
              type="button"
              disabled={startingDemo}
              onClick={() => void handleConfirmStartDemo()}
            >
              {startingDemo ? "Başlatılıyor..." : "Demoyu Başlat"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
