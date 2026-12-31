import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Archive,
  Bell,
  Bot,
  Building2,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  FileText,
  GraduationCap,
  HelpCircle,
  MapPin,
  Megaphone,
  Plus,
  Rocket,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { KpiCard, PageHeader, StatusIndicator } from "@/components/ui/industrial";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { loadWorkspaceCompanyStats } from "@/lib/workspaceCompanyStats";
import { fetchAllRows } from "@/lib/serverPagination";
import { WidgetErrorBoundary } from "@/components/WidgetErrorBoundary";

type DashboardCompany = {
  id: string;
  name?: string | null;
  hazard_class?: string | null;
  employee_count?: number | null;
  visit_frequency?: string | null;
  created_at?: string | null;
};

type DashboardVisit = {
  id: string;
  company_id?: string | null;
  company_name?: string | null;
  visit_date?: string | null;
  visit_time?: string | null;
  visit_type?: string | null;
  notes?: string | null;
  next_visit_date?: string | null;
  status?: string | null;
};

type DashboardStats = {
  companies: number;
  employees: number;
  documents: number;
  trainings: number;
  risks: number;
  visits: number;
};

type VisitCompanySource = "osgb" | "own";

type VisitCompanyOption = {
  id: string;
  name: string;
  source: VisitCompanySource;
  hazardClass?: string | null;
  employeeCount?: number | null;
};

const db = supabase as any;

const announcements = [
  {
    title: "Risk Sihirbazı tek ekranda toplandı",
    date: "31 May 2026",
    tone: "border-cyan-400/40 bg-cyan-500/10 text-cyan-100",
    badge: "Yeni",
  },
  {
    title: "Firma ve çalışan toplu yükleme akışları yenilendi",
    date: "29 May 2026",
    tone: "border-emerald-400/40 bg-emerald-500/10 text-emerald-100",
  },
  {
    title: "Sertifika üretiminde kuyruk ve hata takibi güçlendirildi",
    date: "27 May 2026",
    tone: "border-blue-400/40 bg-blue-500/10 text-blue-100",
  },
  {
    title: "İSGBot canlı pilot güvenlik kontrolleri eklendi",
    date: "24 May 2026",
    tone: "border-violet-400/40 bg-violet-500/10 text-violet-100",
  },
  {
    title: "Evrak takip ve rapor arşivi firma paneline bağlandı",
    date: "21 May 2026",
    tone: "border-amber-400/40 bg-amber-500/10 text-amber-100",
  },
  {
    title: "PDF ve Word çıktılarına Türkçe karakter iyileştirmeleri yapıldı",
    date: "18 May 2026",
    tone: "border-fuchsia-400/40 bg-fuchsia-500/10 text-fuchsia-100",
  },
  {
    title: "WhatsApp ile rapor paylaşım akışı hazırlandı",
    date: "15 May 2026",
    tone: "border-rose-400/40 bg-rose-500/10 text-rose-100",
  },
  {
    title: "OSGB modülünde kapasite ve atama ekranları güncellendi",
    date: "12 May 2026",
    tone: "border-orange-400/40 bg-orange-500/10 text-orange-100",
  },
];

async function safeCount(table: string, filters?: (query: any) => any) {
  try {
    let query = db.from(table).select("id", { count: "exact", head: true });
    if (filters) query = filters(query);
    const { count, error } = await query;
    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.warn(`[Dashboard] ${table} sayısı alınamadı`, error);
    return 0;
  }
}

async function safeRows<T>(table: string, select = "*", limit = 20, filters?: (query: any) => any): Promise<T[]> {
  try {
    let query = db.from(table).select(select).limit(limit);
    if (filters) query = filters(query);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []) as T[];
  } catch (error) {
    console.warn(`[Dashboard] ${table} verisi alınamadı`, error);
    return [];
  }
}

async function loadAssignedOsgbCompanies(userId?: string | null): Promise<VisitCompanyOption[]> {
  if (!userId) return [];

  try {
    const assignments = await fetchAllRows<{ company_id?: string | null }>((from, to) =>
      db
        .from("osgb_assignments")
        .select("company_id")
        .eq("user_id", userId)
        .eq("status", "active")
        .range(from, to),
    );

    const companyIds = Array.from(new Set(assignments.map((item) => item.company_id).filter(Boolean))) as string[];
    if (companyIds.length === 0) return [];

    const companyRows = await fetchAllRows<any>((from, to) =>
      db
        .from("isgkatip_companies")
        .select("id,company_name,hazard_class,employee_count")
        .in("id", companyIds)
        .range(from, to),
    );

    return ((companyRows || []) as any[]).map((company) => ({
      id: String(company.id),
      name: String(company.company_name || "İsimsiz OSGB firması"),
      source: "osgb" as const,
      hazardClass: company.hazard_class || null,
      employeeCount: typeof company.employee_count === "number" ? company.employee_count : null,
    }));
  } catch (error) {
    console.warn("[Dashboard] OSGB atanmış firma listesi alınamadı", error);
    return [];
  }
}

function formatDate(value?: string | null) {
  if (!value) return "Tarih belirtilmedi";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

function getTodayInputValue() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function getCurrentTimeInputValue() {
  return new Date().toTimeString().slice(0, 5);
}

function requestCurrentPosition(): Promise<GeolocationPosition | null> {
  if (!("geolocation" in navigator)) return Promise.resolve(null);

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position),
      () => resolve(null),
      { enableHighAccuracy: true, maximumAge: 60000, timeout: 6000 },
    );
  });
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Günaydın";
  if (hour < 18) return "İyi Günler";
  return "İyi Akşamlar";
}

function getSubscriptionLabel(plan?: string | null, isPaidPlan?: boolean) {
  if (!isPaidPlan) return "Ücretsiz";
  if (plan === "osgb") return "OSGB";
  if (plan === "premium") return "Premium";
  return "Aktif";
}

function FeatureCard({
  title,
  description,
  icon: Icon,
  badge,
  onClick,
}: {
  title: string;
  description: string;
  icon: React.ElementType;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group min-w-0 rounded-lg border bg-card p-4 text-left hover:border-primary"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="rounded-md bg-secondary text-primary p-2">
          <Icon className="h-4 w-4" />
        </div>
        {badge ? (
          <span className="rounded-md bg-secondary px-2 py-1 text-xs font-medium">
            {badge}
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-base font-semibold leading-tight">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <span className="mt-2 inline-flex text-xs font-semibold text-primary">
        İncele <ExternalLink className="ml-1 h-3 w-3 transition group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}

function EmptyVisitState() {
  return (
    <div className="flex min-h-[160px] flex-col items-center justify-center text-center">
      <MapPin className="h-9 w-9 text-primary" />
      <p className="mt-3 text-sm font-semibold">Ziyaret beklemiyor</p>
      <p className="mt-1 text-xs text-muted-foreground">Bugün için planlanmış firma ziyareti görünmüyor.</p>
    </div>
  );
}

function formatDashboardDate(date = new Date()) {
  return new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { plan, isPaidPlan, currentPeriodEnd, trialEndsAt } = useSubscription();
  const subscriptionStart = profile?.subscription_started_at || null;
  const subscriptionEnd = currentPeriodEnd || trialEndsAt || (profile?.subscription_expires_at ? new Date(profile.subscription_expires_at) : null);
  const hasUnlimitedPaidPlan = Boolean(isPaidPlan && (plan === "osgb" || !currentPeriodEnd));
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats>({
    companies: 0,
    employees: 0,
    documents: 0,
    trainings: 0,
    risks: 0,
    visits: 0,
  });
  const [companies, setCompanies] = useState<DashboardCompany[]>([]);
  const [osgbCompanies, setOsgbCompanies] = useState<VisitCompanyOption[]>([]);
  const [visits, setVisits] = useState<DashboardVisit[]>([]);
  const [visitDialogOpen, setVisitDialogOpen] = useState(false);
  const [visitSource, setVisitSource] = useState<VisitCompanySource>("own");
  const [visitSearch, setVisitSearch] = useState("");
  const [selectedVisitCompanyId, setSelectedVisitCompanyId] = useState("");
  const [visitDate, setVisitDate] = useState(getTodayInputValue());
  const [visitTime, setVisitTime] = useState(getCurrentTimeInputValue());
  const [visitNote, setVisitNote] = useState("");
  const [visitSubmitting, setVisitSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    const loadDashboard = async () => {
      setLoading(true);
      const orgId = profile?.organization_id;
      const userId = user?.id;

      const companyFilter = (query: any) => {
        let next = query.eq("is_active", true);
        if (orgId) next = next.eq("organization_id", orgId);
        else if (userId) next = next.eq("user_id", userId);
        return next;
      };

      const userFilter = (query: any) => (userId ? query.eq("user_id", userId) : query);

      const today = getTodayInputValue();
      const [companyRows, workspaceStats, documentCount, trainingCount, riskCount, visitRows, osgbRows] = await Promise.all([
        safeRows<DashboardCompany>("companies", "id,name,hazard_class,employee_count,visit_frequency,created_at", 500, (query) =>
          companyFilter(query).order("created_at", { ascending: false }),
        ),
        loadWorkspaceCompanyStats(orgId, userId),
        safeCount("company_documents", userFilter),
        safeCount("trainings", userFilter),
        safeCount("saved_risk_items", userFilter),
        safeRows<DashboardVisit>("company_visits", "*", 20, (query) => userFilter(query).order("visit_date", { ascending: true })),
        loadAssignedOsgbCompanies(userId),
      ]);

      if (!active) return;

      const todaysVisits = visitRows.filter((visit) => String(visit.visit_date || visit.next_visit_date || "").slice(0, 10) === today);
      const combinedCompanyCount = Math.max(workspaceStats.companies, companyRows.length, osgbRows.length);
      const combinedEmployeeCount = Math.max(
        workspaceStats.employees,
        companyRows.reduce((sum, company) => sum + (typeof company.employee_count === "number" ? company.employee_count : 0), 0),
        osgbRows.reduce((sum, company) => sum + (typeof company.employeeCount === "number" ? company.employeeCount : 0), 0),
      );

      setCompanies(companyRows);
      setOsgbCompanies(osgbRows);
      setVisitSource(osgbRows.length > 0 ? "osgb" : "own");
      setVisits(todaysVisits);
      setStats({
        companies: combinedCompanyCount,
        employees: combinedEmployeeCount,
        documents: documentCount,
        trainings: trainingCount,
        risks: riskCount,
        visits: todaysVisits.length,
      });
      setLoading(false);
    };

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [profile?.organization_id, user?.id]);

  const ownVisitCompanies = useMemo<VisitCompanyOption[]>(
    () =>
      companies.map((company) => ({
        id: company.id,
        name: company.name || "İsimsiz firma",
        source: "own" as const,
        hazardClass: company.hazard_class || null,
        employeeCount: typeof company.employee_count === "number" ? company.employee_count : null,
      })),
    [companies],
  );

  const activeVisitCompanies = visitSource === "osgb" ? osgbCompanies : ownVisitCompanies;
  const selectedVisitCompany = activeVisitCompanies.find((company) => company.id === selectedVisitCompanyId) || null;
  const filteredVisitCompanies = activeVisitCompanies.filter((company) =>
    company.name.toLocaleLowerCase("tr-TR").includes(visitSearch.trim().toLocaleLowerCase("tr-TR")),
  );

  const resetVisitDialog = () => {
    setVisitSearch("");
    setSelectedVisitCompanyId("");
    setVisitDate(getTodayInputValue());
    setVisitTime(getCurrentTimeInputValue());
    setVisitNote("");
    setVisitSource(osgbCompanies.length > 0 ? "osgb" : "own");
  };

  const visitTriggerRef = useRef<HTMLButtonElement>(null);
  const handleOpenVisitDialog = () => {
    resetVisitDialog();
    setVisitDialogOpen(true);
  };

  useEffect(() => {
    if (searchParams.get("visit") !== "1") return;

    handleOpenVisitDialog();
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("visit");
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleVisitSourceChange = (value: VisitCompanySource) => {
    setVisitSource(value);
    setSelectedVisitCompanyId("");
    setVisitSearch("");
  };

  const handleCreateVisit = async () => {
    if (!user?.id) {
      toast.error("Ziyaret kaydı için oturum bulunamadı.");
      return;
    }
    if (!selectedVisitCompany) {
      toast.error("Lütfen ziyaret edilecek firmayı seçin.");
      return;
    }
    if (!visitDate) {
      toast.error("Lütfen ziyaret tarihini seçin.");
      return;
    }

    setVisitSubmitting(true);
    const position = await requestCurrentPosition();
    const locationNote = position
      ? `Konum: ${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`
      : "Konum: alınamadı veya izin verilmedi";
    const sourceLabel = visitSource === "osgb" ? "OSGB görevlendirilmiş firma" : "Kendi firmam";
    const notes = [visitNote.trim(), `Kaynak: ${sourceLabel}`, locationNote].filter(Boolean).join("\n");

    const payload = {
      user_id: user.id,
      organization_id: profile?.organization_id || null,
      company_id: selectedVisitCompany.id,
      visit_date: visitDate,
      visit_time: visitTime || null,
      visit_type: "Firma Ziyareti",
      notes,
      next_visit_date: null,
    };

    const { data, error } = await db.from("company_visits").insert(payload).select("*").single();
    setVisitSubmitting(false);

    if (error) {
      console.error("[Dashboard] ziyaret kaydı oluşturulamadı", error);
      toast.error("Ziyaret kaydı oluşturulamadı.");
      return;
    }

    const createdVisit = {
      ...(data as DashboardVisit),
      company_name: selectedVisitCompany.name,
    };
    setVisits((current) => [createdVisit, ...current].slice(0, 8));
    setStats((current) => ({ ...current, visits: current.visits + 1 }));
    setVisitDialogOpen(false);
    toast.success("Firma ziyareti kaydedildi.");
  };

  const displayName = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Kullanıcı";
  const complianceScore = useMemo(() => {
    if (loading) return 0;
    if (stats.companies === 0) return 0;
    const documentWeight = Math.min(35, stats.documents * 4);
    const employeeWeight = Math.min(25, stats.employees * 2);
    const trainingWeight = Math.min(20, stats.trainings * 3);
    const riskWeight = Math.min(20, stats.risks * 3);
    return Math.max(0, Math.min(100, Math.round(documentWeight + employeeWeight + trainingWeight + riskWeight)));
  }, [loading, stats]);

  const trendSeries = useMemo(() => {
    const raw = [stats.visits, stats.companies, stats.employees, stats.documents, stats.trainings, stats.risks].map((value) =>
      Math.max(0, Number(value) || 0),
    );
    const maxValue = Math.max(...raw, 1);
    return raw.map((value, index) => ({
      x: 18 + index * 52,
      y: 96 - (value / maxValue) * 72,
      value,
    }));
  }, [stats]);
  const trendPoints = trendSeries.map((point) => `${point.x},${point.y}`).join(" ");
  const trendArea = `18,100 ${trendPoints} ${trendSeries[trendSeries.length - 1]?.x ?? 278},100`;
  const hasTrendData = trendSeries.some((point) => point.value > 0);

  const latestCompanies = companies.slice(0, 3);

  const trainingCoverage = Math.min(100, stats.trainings * 10);
  const complianceTone = complianceScore >= 70 ? "success" : complianceScore >= 40 ? "warning" : "danger";
  const complianceLabel = complianceScore >= 70 ? "İyi" : complianceScore >= 40 ? "Orta" : "Düşük";

  return (
    <div className="dashboard-pilot flex w-full min-w-0 flex-col gap-4 px-1 pb-8 sm:px-4">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          eyebrow={`${formatDashboardDate()} · ${getGreeting()}, ${displayName}`}
          title="Kontrol merkezi"
          description="Bugünün saha işi, açık riskler ve yaklaşan yükümlülükler."
        />
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => navigate("/risk-wizard")}>
            Yeni risk değerlendirmesi
          </Button>
          <Button type="button" onClick={() => navigate("/capa")}>
            Yeni DÖF
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            ref={visitTriggerRef}
            onClick={handleOpenVisitDialog}
          >
            <MapPin className="mr-1.5 h-3.5 w-3.5" />
            Firma Ziyareti Bildir
          </Button>
          {hasUnlimitedPaidPlan ? null : (
            <Button
              type="button"
              size="sm"
              onClick={() => navigate("/settings?tab=billing")}
              variant="outline"
              className="h-auto whitespace-normal"
            >
              <Rocket className="mr-1.5 h-3.5 w-3.5" />
              Şimdi Satın Al
            </Button>
          )}
        </div>
      </section>

      <p className="text-sm text-muted-foreground">
        Mevcut Abonelik · {getSubscriptionLabel(plan, isPaidPlan)}
        {" · "}
        {subscriptionStart ? `Başlangıç: ${formatDate(subscriptionStart)}` : "Başlangıç tarihi yok"}
        {" · "}
        {subscriptionEnd ? `Bitiş: ${formatDate(subscriptionEnd.toISOString())}` : "Bitiş: Süresiz"}
      </p>

      <WidgetErrorBoundary name="dashboard-stats">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard title="Aktif firmalar" value={loading ? "..." : stats.companies} icon={Building2} subtitle="Portföy" onClick={() => navigate("/companies")} />
          <KpiCard title="Toplam çalışan" value={loading ? "..." : stats.employees} icon={Users} onClick={() => navigate("/employees")} />
          <KpiCard title="Önemli Risk" value={loading ? "..." : stats.risks} icon={ShieldAlert} subtitle="Risk skoru > 140" tone="danger" onClick={() => navigate("/risk-wizard")} />
          <KpiCard title="Açık görev" value={loading ? "..." : stats.visits} icon={ClipboardList} subtitle="Bugünkü ziyaret" tone="warning" />
          <KpiCard title="Evrak" value={loading ? "..." : stats.documents} icon={FileText} onClick={() => navigate("/profile?tab=documents")} />
          <KpiCard title="Eğitim kapsamı" value={loading ? "..." : `${trainingCoverage}%`} icon={GraduationCap} subtitle={`Eğitime düşen: ${stats.trainings}`} />
        </div>
      </WidgetErrorBoundary>

      <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Aksiyon kuyruğu</h2>
            <span className="text-[12px] text-muted-foreground">{visits.length} kayıt</span>
          </div>
          {visits.length === 0 ? (
            <EmptyVisitState />
          ) : (
            <ul className="divide-y divide-border">
              {visits.slice(0, 6).map((visit) => (
                <li key={visit.id}>
                  <button
                    type="button"
                    className="flex w-full min-w-0 items-center gap-3 py-2.5 text-left hover:bg-secondary/60"
                    onClick={handleOpenVisitDialog}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold">
                      {(visit.company_name || "FZ").slice(0, 2).toLocaleUpperCase("tr-TR")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{visit.company_name || "Firma ziyareti"}</span>
                      <span className="block truncate text-[12px] text-muted-foreground">
                        {visit.visit_type || "Planlı ziyaret"} · {formatDate(visit.visit_date || visit.next_visit_date)}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] text-muted-foreground">{visit.visit_time || "Saat yok"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="self-start p-4">
          <p className="text-sm font-semibold">İSG Uyum Skoru</p>
          <div className="mt-3 flex items-start gap-4">
            <svg viewBox="0 0 72 72" className="h-24 w-24 shrink-0" aria-hidden>
              <circle cx="36" cy="36" r="28" fill="none" stroke="hsl(var(--secondary))" strokeWidth="8" />
              <circle
                cx="36"
                cy="36"
                r="28"
                fill="none"
                stroke="hsl(var(--primary))"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${(complianceScore / 100) * 176} 176`}
                transform="rotate(-90 36 36)"
              />
              <text x="36" y="40" textAnchor="middle" fill="hsl(var(--foreground))" fontSize="16" fontWeight="700">
                {loading ? "…" : complianceScore}
              </text>
            </svg>
            <div className="min-w-0">
              <p className="text-[26px] font-bold tabular-nums">{loading ? "..." : `${complianceScore}/100`}</p>
              <StatusIndicator tone={complianceTone}>{complianceLabel}</StatusIndicator>
              <p className="mt-2 text-[12px] text-muted-foreground">
                {stats.documents} evrak · {stats.employees} çalışan · {stats.trainings} eğitim · {stats.risks} risk kalemi
              </p>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Card className="p-4">
          <p className="text-sm font-semibold">Eğitim kapsamı</p>
          <p className="mt-1 text-[26px] font-bold tabular-nums">{loading ? "..." : `${trainingCoverage}%`}</p>
          <p className="text-[12px] text-muted-foreground">Eğitime düşen kayıt: {stats.trainings}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
            <div className="h-full bg-primary" style={{ width: `${trainingCoverage}%` }} />
          </div>
        </Card>
        <Card className="p-4 md:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <TrendingUp className="h-5 w-5 text-primary" />
              Aktivite Trendi
            </h2>
            <p className="text-xs text-muted-foreground">Toplam: {stats.companies + stats.employees + stats.documents + stats.trainings + stats.risks}</p>
          </div>
          {hasTrendData ? (
            <svg viewBox="0 0 300 110" className="h-36 w-full overflow-visible" role="img" aria-label="Aktivite trendi">
              {[20, 40, 60, 80, 100].map((y) => (
                <line key={y} x1="0" x2="300" y1={y} y2={y} stroke="hsl(var(--border))" strokeDasharray="3 4" />
              ))}
              <polygon points={trendArea} fill="hsl(var(--primary) / 0.12)" />
              <polyline points={trendPoints} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              {trendSeries.map((point) => (
                <circle key={`${point.x}-${point.y}`} cx={point.x} cy={point.y} r="3.5" fill="hsl(var(--primary))" />
              ))}
            </svg>
          ) : (
            <div className="grid h-36 place-items-center rounded-lg border border-dashed bg-secondary text-center text-xs text-muted-foreground">
              Henüz trend oluşturacak firma, çalışan veya operasyon kaydı yok.
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <button
          type="button"
          onClick={() => navigate("/profile?tab=companies")}
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4 text-left hover:border-primary"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="shrink-0 rounded-md bg-secondary p-2 text-primary">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold">Yeni Firma Ekle</p>
              <p className="text-xs text-muted-foreground">Firma bilgilerini kaydet</p>
            </div>
          </div>
          <Badge variant="secondary">Toplu Yükle</Badge>
        </button>
        <button
          type="button"
          onClick={() => navigate("/docs/isg-bot-setup")}
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4 text-left hover:border-primary"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="shrink-0 rounded-md bg-secondary p-2 text-primary">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold">Yardım Merkezi</p>
              <p className="text-xs text-muted-foreground">Platform rehberleri, adım adım videolar ve pratik çözümler.</p>
            </div>
          </div>
          <ChevronDown className="-rotate-90 h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <FeatureCard title="Firma Arşivi" description="OSGB yönetim PDF belgelerini yükleyin, indeksleyin ve güvenle saklayın." icon={Archive} badge="Yeni" onClick={() => navigate("/profile?tab=archive")} />
        <FeatureCard title="Firma Yetki" description="OSGB yönetim firmalarınızla portal bağlantısı açın, kendileri yönetsin." icon={Zap} badge="Yeni" onClick={() => navigate("/profile?tab=settings")} />
        <FeatureCard title="Chrome Store" description="İSGBot eklentisini yükleyin, otomatik güncelleme alın." icon={Bot} badge="Google" onClick={() => navigate("/docs/isg-bot-setup")} />
        <FeatureCard title="Risk Sihirbazı" description="Akıllı değerlendirme adımlarıyla risk raporu üretin." icon={ShieldAlert} badge="Yeni" onClick={() => navigate("/risk-wizard")} />
        <FeatureCard title="İSG Robot AI" description="Sektörel İSG sorularınız için akıllı danışmanlık alın." icon={Sparkles} badge="AI" onClick={() => navigate("/isg-bot")} />
        <FeatureCard title="Davet Et Kazan" description="Arkadaş davet et, üyelik sürenize avantaj kazandırın." icon={UserPlus} badge="Hediye" onClick={() => navigate("/settings?tab=organization")} />
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between border-b border-border pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Bell className="h-4 w-4 text-primary" />
              Duyurular & Yenilikler
            </CardTitle>
            <Badge variant="secondary">Güncel</Badge>
          </CardHeader>
          <CardContent className="max-h-[430px] space-y-2 overflow-y-auto p-3">
            {announcements.map((item) => (
              <button
                key={item.title}
                type="button"
                className="flex w-full flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2 text-left"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <Megaphone className="h-3.5 w-3.5 shrink-0" />
                    <span className="text-xs font-semibold">{item.title}</span>
                    {item.badge ? <Badge variant="secondary">{item.badge}</Badge> : null}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{item.date}</span>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Building2 className="h-4 w-4 text-primary" />
              Son Firmalar
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {latestCompanies.length === 0 ? (
              <p className="rounded-lg border bg-secondary p-4 text-center text-xs text-muted-foreground">Henüz firma eklenmemiş.</p>
            ) : (
              latestCompanies.map((company) => (
                <div key={company.id} className="rounded-lg border bg-secondary p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="min-w-0 text-sm font-semibold">{company.name || "İsimsiz firma"}</p>
                    <Badge variant="secondary">{company.hazard_class || "Sınıf yok"}</Badge>
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex flex-wrap justify-between text-xs text-muted-foreground">
                      <span>Takip doluluğu</span>
                      <span>{Math.min(100, Number(company.employee_count || 0) * 10)}%</span>
                    </div>
                    <Progress value={Math.min(100, Number(company.employee_count || 0) * 10)} className="h-1.5" />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={visitDialogOpen} onOpenChange={(open) => {
        setVisitDialogOpen(open);
        if (!open) resetVisitDialog();
      }}>
        <DialogContent returnFocusRef={visitTriggerRef} aria-describedby={undefined} className="visit-dialog max-h-[calc(100dvh-28px)] max-w-[520px] overflow-y-auto bg-card p-0">
          <DialogHeader className="border-b border-border px-4 py-5">
            <DialogTitle className="flex flex-wrap items-center gap-3 pr-8 text-lg font-semibold">
              <span className="flex min-w-0 items-center gap-3">
                <MapPin className="h-6 w-6 text-primary" />
                Firma Ziyareti Bildir
              </span>
              <Badge variant="secondary">Ziyaretederim</Badge>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5 p-4 sm:p-6">
            <div className="space-y-2">
              <Label htmlFor="visit-source">Firma Kaynağı</Label>
              <Select value={visitSource} onValueChange={(value) => handleVisitSourceChange(value as VisitCompanySource)}>
                <SelectTrigger id="visit-source" className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="own">Kendi Firmalarım ({ownVisitCompanies.length})</SelectItem>
                  <SelectItem value="osgb" disabled={osgbCompanies.length === 0}>
                    OSGB Görevlendirilen Firmalar ({osgbCompanies.length})
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-semibold">Ziyaret Edilen Firma ({activeVisitCompanies.length})</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <Input
                  value={visitSearch}
                  onChange={(event) => setVisitSearch(event.target.value)}
                  placeholder="Firma ara (ünvan veya takma ad)..."
                  className="h-11 pl-10" aria-label="Ziyaret edilecek firmayı ara"
                />
              </div>

              <div className="max-h-[310px] space-y-2 overflow-y-auto pr-1">
                {filteredVisitCompanies.length === 0 ? (
                  <div className="rounded-lg border border-dashed bg-secondary p-5 text-center text-sm text-muted-foreground">
                    Bu kaynakta firma bulunamadı.
                  </div>
                ) : (
                  filteredVisitCompanies.map((company) => (
                    <button
                      key={`${company.source}-${company.id}`}
                      type="button"
                      aria-pressed={selectedVisitCompanyId === company.id}
                      onClick={() => setSelectedVisitCompanyId(company.id)}
                      className={cn(
                        "flex w-full flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors",
                        selectedVisitCompanyId === company.id
                          ? "border-primary bg-secondary text-primary"
                          : "border-border bg-card hover:border-primary",
                      )}
                    >
                      <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 break-words font-semibold">{company.name}</span>
                      {company.hazardClass ? <Badge variant="secondary">{company.hazardClass}</Badge> : null}
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="visit-date">Ziyaret Tarihi</Label>
                <Input id="visit-date" type="date" value={visitDate} onChange={(event) => setVisitDate(event.target.value)} className="max-w-full" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="visit-time">Saat</Label>
                <Input id="visit-time" type="time" value={visitTime} onChange={(event) => setVisitTime(event.target.value)} className="max-w-full" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="visit-note">Ziyaret Notu</Label>
              <Textarea
                id="visit-note"
                value={visitNote}
                onChange={(event) => setVisitNote(event.target.value)}
                placeholder="Kısa ziyaret notu..."
                className="min-h-20"
              />
            </div>

            <Button
              type="button"
              onClick={() => void handleCreateVisit()}
              disabled={visitSubmitting || !selectedVisitCompany}
              className="w-full"
            >
              <Send className="mr-2 h-4 w-4" />
              {visitSubmitting ? "Ziyaret kaydediliyor..." : "Ziyaret Yapıldı"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">Butona bastığınızda tarayıcınızdan konum izni istenebilir.</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
