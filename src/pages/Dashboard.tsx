import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Archive,
  Bot,
  Building2,
  CalendarDays,
  ClipboardList,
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
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { PageHeader, StatusIndicator, SectionHeader } from "@/components/ui/industrial";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { OperationMetrics, ScopeNotice } from "@/components/OperationMetrics";
import { complianceScore, documentDates } from "@/lib/operationSummary";
import type { OsgbWorkspaceTaskRecord } from "@/lib/osgbPlatform";
import { Link } from "react-router-dom";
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

type DashboardStats = Record<"companies" | "employees" | "documents" | "trainings" | "risks" | "visits", number | null>;
type Capa = { id: string; status: string; priority: string; deadline: string; assigned_person: string; non_conformity: string; company_id?: string };
type DocumentDate = { valid_until: string | null; company_id: string };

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
    badge: "Yeni",
  },
  {
    title: "Firma ve çalışan toplu yükleme akışları yenilendi",
    date: "29 May 2026",
  },
  {
    title: "Sertifika üretiminde kuyruk ve hata takibi güçlendirildi",
    date: "27 May 2026",
  },
  {
    title: "İSGBot canlı pilot güvenlik kontrolleri eklendi",
    date: "24 May 2026",
  },
  {
    title: "Evrak takip ve rapor arşivi firma paneline bağlandı",
    date: "21 May 2026",
  },
  {
    title: "PDF ve Word çıktılarına Türkçe karakter iyileştirmeleri yapıldı",
    date: "18 May 2026",
  },
  {
    title: "WhatsApp ile rapor paylaşım akışı hazırlandı",
    date: "15 May 2026",
  },
  {
    title: "OSGB modülünde kapasite ve atama ekranları güncellendi",
    date: "12 May 2026",
  },
];

async function userRecords<T>(table: string, columns: string, userId: string) {
  try {
    return await fetchAllRows<T>((from, to) => db.from(table).select(columns).eq("user_id", userId)
      .order("id", { ascending: true }).range(from, to));
  } catch {
    return null;
  }
}

async function userCount(table: string, userId: string) {
  const { count, error } = await db.from(table).select("id", { count: "exact", head: true }).eq("user_id", userId);
  return error ? null : count;
}

async function loadAssignedOsgbCompanies(userId?: string | null): Promise<VisitCompanyOption[] | null> {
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

    const companyRows = await fetchAllRows<{ id: string; company_name: string; hazard_class: string; employee_count: number }>((from, to) =>
      db
        .from("isgkatip_companies")
        .select("id,company_name,hazard_class,employee_count")
        .in("id", companyIds)
        .range(from, to),
    );

    return companyRows.map((company) => ({
      id: String(company.id),
      name: String(company.company_name || "İsimsiz OSGB firması"),
      source: "osgb" as const,
      hazardClass: company.hazard_class || null,
      employeeCount: typeof company.employee_count === "number" ? company.employee_count : null,
    }));
  } catch (error) {
    console.warn("[Dashboard] OSGB atanmış firma listesi alınamadı", error);
    return null;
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

function Score({ value }: { value: number | null }) {
  const tone = value === null ? "info" : value >= 70 ? "success" : value >= 40 ? "warning" : "danger";
  return <Card className="p-4">
    <SectionHeader title="İSG Uyum Skoru" icon={ShieldCheck} />
    <div className="mt-4 flex flex-wrap items-center gap-4">
      {value !== null && <div className="relative grid size-24 max-w-full shrink-0 place-items-center">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="44" stroke="hsl(var(--secondary))" strokeWidth="8" fill="none" />
          <circle cx="50" cy="50" r="44" stroke={tone === "danger" ? "hsl(var(--destructive))" : "hsl(var(--" + tone + "))"} strokeWidth="8" fill="none" pathLength="100" strokeDasharray={value + " 100"} />
        </svg>
        <span className="ui-number">{value}<span className="text-xs text-muted-foreground">/100</span></span>
      </div>}
      <div className="min-w-0 flex-1">
        <StatusIndicator tone={tone}>{value === null ? "Veri alınamadı" : value >= 70 ? "İyi" : value >= 40 ? "Orta" : "Düşük"}</StatusIndicator>
        <p className="mt-2 text-xs text-muted-foreground">Firma, çalışan, evrak, eğitim ve risk kayıtlarına göre</p>
      </div>
    </div>
  </Card>;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { plan, isPaidPlan, currentPeriodEnd, trialEndsAt, canAccessOsgb, loading: planLoading, isDemoActive, status } = useSubscription();
  const subscriptionStart = profile?.subscription_started_at || null;
  const subscriptionEnd = currentPeriodEnd || trialEndsAt || (profile?.subscription_expires_at ? new Date(profile.subscription_expires_at) : null);
  const hasUnlimitedPaidPlan = Boolean(isPaidPlan && (plan === "osgb" || !currentPeriodEnd));
  const [documents, setDocuments] = useState<DocumentDate[] | null>(null);
  const [capa, setCapa] = useState<Capa[] | null>(null);
  const [taskLoading, setTaskLoading] = useState(false);
  const [tasks, setTasks] = useState<OsgbWorkspaceTaskRecord[] | null>(null);
  const [visitsFailed, setVisitsFailed] = useState(false);
  const [companiesFailed, setCompaniesFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats>({
    companies: null,
    employees: null,
    documents: null,
    trainings: null,
    risks: null,
    visits: null,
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
      setCompanies([]);
      setSelectedVisitCompanyId("");
      setOsgbCompanies([]);
      setVisits([]);
      setDocuments(null);
      setCapa(null);
      const orgId = profile?.organization_id;
      const userId = user?.id;

      if (!userId) return;
      const today = getTodayInputValue();
      const [companiesResult, workspaceStats, docs, trainingCount, riskCount, visitsResult, assigned, records] = await Promise.all([
        db.from("companies").select("id,name,hazard_class,employee_count,visit_frequency,created_at")
          .eq("is_active", true).eq(orgId ? "organization_id" : "user_id", orgId ?? userId)
          .order("created_at", { ascending: false }).limit(500),
        loadWorkspaceCompanyStats(orgId, userId),
        userRecords<DocumentDate>("company_documents", "id,company_id,valid_until", userId),
        userCount("trainings", userId),
        userCount("saved_risk_items", userId),
        db.from("company_visits").select("id,company_id,visit_date,visit_time,visit_type,notes,next_visit_date,status").eq("user_id", userId)
          .or(`visit_date.eq.${today},and(visit_date.is.null,next_visit_date.eq.${today})`).order("visit_time", { ascending: true }).limit(20),
        loadAssignedOsgbCompanies(userId),
        userRecords<Capa>("capa_records", "id,status,priority,deadline,assigned_person,non_conformity", userId),
      ]);
      if (!active) return;
      const companyRows: DashboardCompany[] = companiesResult.data ?? [];
      const visitRows: DashboardVisit[] = visitsResult.data ?? [];
      const osgbRows = assigned ?? [];
      setCompaniesFailed(!!companiesResult.error);
      setVisitsFailed(!!visitsResult.error);
      setDocuments(docs);
      setCapa(records);

      const todaysVisits = visitRows.filter((visit) => String(visit.visit_date || visit.next_visit_date || "").slice(0, 10) === today);
      const combinedCompanyCount = workspaceStats.companies === null || !assigned || companiesResult.error ? null : Math.max(workspaceStats.companies, companyRows.length, osgbRows.length);
      const combinedEmployeeCount = workspaceStats.employees === null || !assigned || companiesResult.error ? null : Math.max(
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
        documents: docs?.length ?? null,
        trainings: trainingCount,
        risks: riskCount,
        visits: visitsResult.error ? null : todaysVisits.length,
      });
      setLoading(false);
    };

    void loadDashboard().catch(() => {
      if (!active) return;
      setStats({ companies: null, employees: null, visits: null, documents: null, trainings: null, risks: null });
      setVisitsFailed(true);
      setCompaniesFailed(true);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [profile?.organization_id, user?.id]);

  const taskOrg = !planLoading && canAccessOsgb ? profile?.organization_id : null;
  useEffect(() => {
    setTasks(null);
    setTaskLoading(!!taskOrg);
    if (!taskOrg) return;
    let active = true;
    void import("@/lib/osgbPlatform").then(({ listOsgbTasksWorkspace }) => listOsgbTasksWorkspace(taskOrg))
      .then(rows => { if (active) setTasks(rows.filter(row => row.status === "open" || row.status === "in_progress")); })
      .catch(() => { if (active) setTasks(null); })
      .finally(() => { if (active) setTaskLoading(false); });
    return () => { active = false; };
  }, [taskOrg]);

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
    setStats((current) => ({ ...current, visits: current.visits === null ? null : current.visits + 1 }));
    setVisitDialogOpen(false);
    toast.success("Firma ziyareti kaydedildi.");
  };

  const displayName = profile?.full_name || user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Kullanıcı";
  const today = getTodayInputValue();
  const dates = documents && documentDates(documents, today);
  const openCapa = capa?.filter(record => record.status === "Açık" || record.status === "Devam Ediyor")
    .sort((a, b) => (a.deadline || "").localeCompare(b.deadline || ""));
  const companyName = (id?: string | null) => companies.find(row => row.id === id)?.name || osgbCompanies.find(row => row.id === id)?.name;
  const latestCompanies = companies.slice(0, 3);
  const shortcuts = [
    ["Yeni Firma Ekle", "/profile?tab=companies", Plus],
    ["Firma Arşivi", "/profile?tab=archive", Archive],
    ["Firma Yetki", "/profile?tab=settings", Zap],
    ["Risk Sihirbazı", "/risk-wizard", ShieldAlert],
    ["İSG Robot AI", "/isg-bot", Sparkles],
    ["Yardım Merkezi", "/docs/isg-bot-setup", HelpCircle],
    ["Chrome Store", "/docs/isg-bot-setup", Bot],
    ["Davet Et Kazan", "/settings?tab=organization", UserPlus],
  ] as const;
  const panel = "min-w-0 space-y-3 p-4";
  const row = "flex min-w-0 flex-wrap items-center justify-between gap-2 border-t py-3 text-sm hover:text-primary";
  const empty = (label: string) => <p className="text-sm text-muted-foreground">{loading || taskLoading ? "Yükleniyor…" : label}</p>;
  const planName = planLoading ? "Yükleniyor…" : isDemoActive ? "OSGB Demo" : status === "trial" ? "Deneme" :
    status === "past_due" ? "Ödeme bekleniyor" : getSubscriptionLabel(plan, isPaidPlan);
  return (
    <div className="dashboard-pilot min-w-0 space-y-4 pb-6">
      <div className="border-b pb-4">
        <PageHeader title="İSG Operasyon Kontrol Merkezi" description={
          <>{getGreeting()}, {displayName} · {profile?.organization_id ? "Organizasyon" : "Kişisel çalışma alanı"} · {formatDate(today)}</>
        } actions={<>
          <Button variant="outline" className="h-auto whitespace-normal" onClick={() => navigate("/profile?tab=companies")}><Plus />Yeni Firma Ekle</Button>
          <Button variant="outline" onClick={() => navigate("/risk-wizard")}>Risk Sihirbazı</Button>
          <Button variant="outline" onClick={() => navigate("/capa")}>DÖF Yönetimi</Button>
          <Button ref={visitTriggerRef} onClick={handleOpenVisitDialog} className="h-auto whitespace-normal"><MapPin />Firma Ziyareti Bildir</Button>
        </>} />
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <Link to="/settings?tab=billing" className="inline-flex items-center font-semibold text-primary">Abonelik: {planName}</Link>
          {subscriptionStart && <span>Başlangıç: {formatDate(subscriptionStart)}</span>}
          {subscriptionEnd && <span>Bitiş: {formatDate(subscriptionEnd.toISOString())}</span>}
          {!hasUnlimitedPaidPlan && !planLoading && <Button variant="outline" size="sm" onClick={() => navigate("/settings?tab=billing")}><Rocket />Şimdi Satın Al</Button>}
        </div>
      </div>
      <WidgetErrorBoundary name="dashboard-stats">
        <OperationMetrics loading={loading || taskLoading} items={[
          { title: "Aktif firmalar", value: stats.companies, icon: Building2, to: "/companies" },
          { title: "Çalışanlar", value: stats.employees, icon: Users, to: "/employees" },
          { title: "Açık DÖF", value: openCapa?.length ?? null, icon: ClipboardList, to: "/capa", tone: "warning" },
          { title: "Süresi dolan evrak", value: dates?.expired ?? null, icon: FileText, to: "/profile?tab=documents", tone: "danger" },
          { title: "Yaklaşan evrak", value: dates?.upcoming ?? null, subtitle: "Bugün ve 30 gün", icon: CalendarDays, to: "/profile?tab=documents", tone: "warning" },
          ...(taskOrg ? [{ title: "Açık görevler", value: tasks?.length ?? null, icon: ClipboardList, to: "/osgb/tasks", subtitle: "OSGB" }] : []),
          { title: "Kayıtlı riskler", value: stats.risks, icon: ShieldAlert, to: "/profile?tab=risks" },
          { title: "Eğitim kayıtları", value: stats.trainings, icon: GraduationCap, to: "/profile?tab=trainings" },
        ]} />
        {!loading && <ScopeNotice companies={stats.companies} employees={stats.employees} />}
      </WidgetErrorBoundary>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Card className={panel}>
            <SectionHeader title="Öncelikli işlemler" icon={ClipboardList} />
            {taskOrg && tasks?.filter(task => task.dueDate && task.dueDate < today).slice(0, 3).map(task =>
              <Link key={task.id} to={"/osgb/tasks?taskId=" + encodeURIComponent(task.id)} className={row}>
                <span className="min-w-0 flex-1"><strong>{task.title}</strong>
                  <span className="block text-xs text-muted-foreground">{[task.companyName, task.assignedTo].filter(Boolean).join(" · ")}</span>
                </span>
                <StatusIndicator tone="danger">Geciken görev · {task.status === "open" ? "Açık" : "Devam ediyor"} · {formatDate(task.dueDate)}</StatusIndicator>
              </Link>)}
            {openCapa?.slice(0, 4).map(record => <Link key={record.id} className={row} to={"/capa?status=" + encodeURIComponent(record.status)}>
              <span className="min-w-0 flex-1"><strong>{record.non_conformity}</strong>
                <span className="block text-xs text-muted-foreground">{[companyName(record.company_id), record.assigned_person].filter(Boolean).join(" · ")}</span>
              </span>
              <StatusIndicator tone={record.priority === "Kritik" || record.deadline < today ? "danger" : "warning"}>
                {record.status} · {record.priority} · {formatDate(record.deadline)}
              </StatusIndicator>
            </Link>)}
            {dates?.dated.slice(0, 3).map((doc, index) => <Link key={index} className={row} to="/profile?tab=documents">
              <span>{companyName(doc.companyId) || "Evrak takibi"}</span>
              <StatusIndicator tone={doc.expired ? "danger" : "warning"}>{doc.expired ? "Süresi doldu" : "Yaklaşıyor"} · {formatDate(doc.date)}</StatusIndicator>
            </Link>)}
            {loading ? empty("") : !dates || !openCapa || (taskOrg && !tasks) ? empty("Bazı kayıtlar alınamadı.") :
              !dates.dated.length && !openCapa.length && !tasks?.some(task => task.dueDate && task.dueDate < today) && empty("Öncelikli kayıt yok.")}
          </Card>
          <Card className={panel}>
            <SectionHeader title="Hızlı erişim" />
            <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
              {shortcuts.map(([title, to, Icon]) => <Link key={title} to={to} className="flex min-h-11 min-w-0 items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-primary-subtle hover:text-primary">
                <Icon className="size-4 shrink-0 text-primary" />{title}
              </Link>)}
            </div>
          </Card>
          <Card className={panel}>
            <SectionHeader title="Son firmalar" icon={Building2} />
            {latestCompanies.length ? latestCompanies.map(company => <Link key={company.id} className={row} to="/companies">
              <span className="min-w-0 flex-1 font-medium">{company.name || "İsimsiz firma"}</span>
              <span className="text-xs text-muted-foreground">{company.hazard_class} {company.employee_count != null && "· " + company.employee_count.toLocaleString("tr-TR") + " çalışan"}</span>
            </Link>) : empty(companiesFailed ? "Veri alınamadı" : "Henüz firma eklenmemiş.")}
          </Card>
        </div>
        <aside className="min-w-0 space-y-4">
          {loading ? <Card className="p-4" role="status">Uyum skoru yükleniyor…</Card> : <Score value={complianceScore(stats)} />}
          <Card className={panel}>
            <SectionHeader icon={CalendarDays} title="Bugünkü ziyaretler" actions={<Link className="text-sm text-primary" to="/profile?tab=visits">Program</Link>} />
            {visits.length ? visits.slice(0, 5).map(visit => <div key={visit.id} className="border-t pt-3 text-sm">
              <p className="font-semibold">{visit.company_name || companyName(visit.company_id) || "Firma ziyareti"}</p>
              <p className="text-muted-foreground">{visit.visit_time || "Saat yok"} · {visit.visit_type || "Ziyaret"}</p>
              {visit.notes && <p className="line-clamp-2 text-xs">{visit.notes}</p>}
            </div>) : empty(visitsFailed ? "Veri alınamadı" : "Bugün ziyaret yok.")}
          </Card>
          <Card className={panel}>
            <SectionHeader title="Duyurular" icon={Megaphone} />
            <ul className="divide-y">
              {announcements.map(item => <li key={item.title} className="py-2 text-sm">
                {item.title} <span className="block text-xs text-muted-foreground">{item.date}</span>
              </li>)}
            </ul>
          </Card>
        </aside>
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
                    {companiesFailed && visitSource === "own" ? "Veri alınamadı" : "Bu kaynakta firma bulunamadı."}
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
