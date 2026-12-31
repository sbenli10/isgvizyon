import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileCheck,
  KeyRound,
  Link2,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { OsgbManagementTab } from "@/components/osgb/OSGBManagementDialog";
import { PageHeader } from "@/components/ui/industrial";

const OSGBManagementDialog = lazy(() =>
  import("@/components/osgb/OSGBManagementDialog").then((module) => ({ default: module.OSGBManagementDialog })),
);

const features = [
  {
    title: "Personel Havuzu",
    description: "İGU, işyeri hekimi ve DSP ekiplerinizi rol, kapasite ve doluluk bilgileriyle tek merkezde yönetin.",
    icon: Users,
    badge: "YENİ",
  },
  {
    title: "Firma Yönetimi",
    description: "Hizmet verilen firmaları, sözleşmeleri ve tehlike sınıfı bilgilerini güncel tutun.",
    icon: Building2,
  },
  {
    title: "Atama Takibi",
    description: "Firma-personel eşleşmelerini dakika bazında izleyin, eksik süreleri hızlıca yakalayın.",
    icon: Briefcase,
  },
  {
    title: "Evrak Takibi",
    description: "Yasal belge, yükümlülük ve geçerlilik tarihlerini operasyon akışına bağlayın.",
    icon: FileCheck,
  },
  {
    title: "Personel Görevlendirme",
    description: "Uygun personeli doğru firmaya yönlendiren pratik görevlendirme akışları oluşturun.",
    icon: UserPlus,
    badge: "YENİ",
  },
  {
    title: "Firma Takibi",
    description: "Sözleşme, risk, tahsilat ve açık iş durumlarını firma bazında takip edin.",
    icon: ShieldCheck,
  },
  {
    title: "Finans Yönetimi",
    description: "Tahsilat, bekleyen ödeme ve kârlılık görünümünü OSGB operasyonuyla birlikte yönetin.",
    icon: Wallet,
  },
  {
    title: "İSG-KATİP Entegrasyonu",
    description: "İSG-KATİP verisini senkronize ederek saha ve yönetim süreçlerinde zaman kazanın.",
    icon: Link2,
    badge: "YENİ",
  },
];

const benefits = [
  "Tüm OSGB operasyonlarınızı tek panelden yönetin",
  "Yasal çalışma süresi gereksinimlerini otomatik hesaplayın",
  "Geciken ödemeleri ve yaklaşan sözleşmeleri görüntüleyin",
  "Detaylı rapor ve analizlerle iş süreçlerinizi optimize edin",
  "Personel kapasitelerini ve doluluk oranlarını anlık takip edin",
  "Evrak geçerlilik tarihlerini otomatik takip edin",
  "İSG-KATİP ile entegre çalışarak zaman kazanın",
  "Mobil uyumlu arayüz ile her yerden erişin",
];

const steps = [
  {
    title: "Personel Ekleyin",
    description: "İGU, İH ve DSP personellerinizi havuza ekleyin",
  },
  {
    title: "Firma Kaydedin",
    description: "Hizmet verdiğiniz firmaları sisteme tanımlayın",
  },
  {
    title: "Atama Yapın",
    description: "Personelleri firmalara dakika bazında atayın",
  },
  {
    title: "Takip Edin",
    description: "Evrak, finans ve raporları kolayca yönetin",
  },
];

const osgbDialogTabs = new Set<OsgbManagementTab>([
  "dashboard",
  "personnel",
  "companies",
  "employees",
  "tracking",
  "finance",
  "assignments",
  "authorization",
  "visits",
  "portalUploads",
  "archive",
  "katip",
  "partners",
]);

export default function OSGBModule() {
  const location = useLocation();
  const navigate = useNavigate();
  const [manualManagementOpen, setManualManagementOpen] = useState(false);
  const howToRef = useRef<HTMLElement | null>(null);

  const requestedPanel = useMemo(() => {
    const panel = new URLSearchParams(location.search).get("panel");
    return panel && osgbDialogTabs.has(panel as OsgbManagementTab) ? (panel as OsgbManagementTab) : undefined;
  }, [location.search]);

  const managementOpen = manualManagementOpen || Boolean(requestedPanel);
  const hideMarketingShell = Boolean(requestedPanel);

  const handleManagementOpenChange = (open: boolean) => {
    setManualManagementOpen(open);

    if (!open && location.search.includes("panel=")) {
      const params = new URLSearchParams(location.search);
      params.delete("panel");
      const search = params.toString();
      navigate({ pathname: location.pathname, search: search ? `?${search}` : "" }, { replace: true });
    }
  };

  const scrollToHowTo = () => {
    howToRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="ii-module w-full min-w-0 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {hideMarketingShell ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-border bg-card text-sm text-muted-foreground">
          OSGB paneli açılıyor...
        </div>
      ) : (
      <>
      <section className="overflow-hidden rounded-xl border border-border bg-card p-6 shadow-[var(--ui-shadow)] lg:p-8">
        <div className="grid gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-center">
          <div className="space-y-6">
            <PageHeader
              icon={Briefcase}
              eyebrow="OSGB ve sistem"
              title="OSGB yönetimi"
              description="Personel, görevlendirme, finans, ziyaret ve İSG-KATİP akışı aynı operasyon panelinde."
            />
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" onClick={scrollToHowTo}>
                Nasıl Kullanılır?
              </Button>
              <Badge variant="outline">Tek panel · Çoklu operasyon</Badge>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-secondary p-5">
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
                <KeyRound className="h-5 w-5 text-primary" />
                <div>
                  <p className="font-semibold text-foreground">Yönetim paneli hazır</p>
                  <p className="text-sm text-muted-foreground">Tüm OSGB operasyonlarını tablar üzerinden açın.</p>
                </div>
              </div>
              <Button type="button" size="lg" className="w-full justify-between" onClick={() => setManualManagementOpen(true)}>
                OSGB Modülünü Aç
                <ArrowRight className="h-5 w-5" />
              </Button>
              <Button type="button" size="lg" variant="outline" className="w-full" onClick={() => setManualManagementOpen(true)}>
                Hemen Başla
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="mb-1 flex flex-wrap gap-1">
        {[
          ["dashboard", "Dashboard"],
          ["personnel", "Personel Havuzu"],
          ["companies", "OSGB Firmaları"],
          ["tracking", "Firma Takip"],
          ["finance", "Finans"],
          ["assignments", "Personel Görevlendirme"],
          ["katip", "İSG-KATİP"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-secondary px-3 text-[13px] text-muted-foreground hover:text-foreground"
            onClick={() => {
              const params = new URLSearchParams(location.search);
              params.set("panel", id);
              navigate({ pathname: location.pathname, search: `?${params.toString()}` });
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="ui-section text-foreground">Operasyon modülleri</h2>
          <p className="mt-2 text-sm text-muted-foreground">OSGB ekiplerinin günlük operasyonunu hızlandıran ana yetenekler.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="rounded-xl border border-border bg-card p-5 transition hover:border-primary/40">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-500/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  {feature.badge ? <Badge className="bg-emerald-500/15 text-[hsl(var(--success))] hover:bg-emerald-500/15">{feature.badge}</Badge> : null}
                </div>
                <h3 className="text-base font-semibold text-foreground">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5 lg:p-6">
        <h2 className="ui-section text-foreground">OSGB Modülü ile Neler Kazanırsınız?</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {benefits.map((benefit) => (
            <div key={benefit} className="flex items-start gap-3 rounded-xl border border-border bg-secondary p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              <span className="text-sm leading-6 text-foreground">{benefit}</span>
            </div>
          ))}
        </div>
      </section>

      <section ref={howToRef} className="space-y-4 scroll-mt-6">
        <div>
          <h2 className="ui-section text-foreground">Nasıl Kullanılır?</h2>
          <p className="mt-2 text-sm text-muted-foreground">Dört adımda OSGB yönetim akışınızı canlıya alın.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {steps.map((step, index) => (
            <div key={step.title} className="rounded-xl border border-border bg-card p-5">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {index + 1}
              </div>
              <h3 className="text-base font-semibold text-foreground">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-primary/20 bg-secondary p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <ClipboardCheck className="mt-1 h-5 w-5 text-primary" />
            <div>
              <p className="font-semibold text-foreground">Operasyon paneline geçmeye hazır mısınız?</p>
              <p className="mt-1 text-sm text-muted-foreground">Dashboard, personel, firma, finans, arşiv ve İSG-KATİP senkronizasyonunu tek dialog içinde yönetin.</p>
            </div>
          </div>
          <Button type="button" onClick={() => setManualManagementOpen(true)}>
            Hemen Başla
          </Button>
        </div>
      </section>

      </>
      )}

      {managementOpen ? (
        <Suspense fallback={null}>
          <OSGBManagementDialog open={managementOpen} onOpenChange={handleManagementOpenChange} initialTab={requestedPanel} />
        </Suspense>
      ) : null}
    </div>
  );
}
