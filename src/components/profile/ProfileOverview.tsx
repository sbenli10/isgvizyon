import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Building2, CalendarDays, ClipboardList, FileText, GraduationCap, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { loadWorkspaceCompanyStats } from "@/lib/workspaceCompanyStats";
import { OperationMetrics, ScopeNotice } from "@/components/OperationMetrics";
import { SectionHeader } from "@/components/ui/industrial";
import { Card } from "@/components/ui/card";

const tables = ["capa_records", "periodic_controls", "board_meetings", "reports", "trainings", "company_documents"] as const;
type Counts = Record<typeof tables[number], number | null>;

async function loadOverview(userId: string, orgId: string | null) {
  // The generated client predates the workspace column used by CompanyManager.
  const companyQuery = supabase.from("companies").select("id,name").eq("is_active", true);
  const scoped = orgId ? companyQuery.filter("organization_id", "eq", orgId) : companyQuery.eq("user_id", userId);
  const companies = scoped.order("created_at", { ascending: false }).limit(5);
  const employees = supabase.from("employees").select("id,first_name,last_name,full_name,job_title,company_id", { count: "exact" })
    .eq("is_active", true).order("first_name").limit(5);
  const db = supabase as unknown as { from(table: typeof tables[number]): {
    select(columns: string, options: { head: true; count: "exact" }): {
      eq(key: string, value: string): PromiseLike<{ count: number | null; error: unknown }>;
    };
  } };
  const [workspace, firms, people, counts] = await Promise.all([
    loadWorkspaceCompanyStats(orgId, userId), companies, employees,
    Promise.all(tables.map(async table => {
      const result = await db.from(table).select("id", { head: true, count: "exact" }).eq("user_id", userId);
      return [table, result.error ? null : result.count] as const;
    })),
  ]);
  return {
    companies: firms.error ? null : firms.data,
    employees: people.error ? null : people.data,
    workspace: {
      companies: workspace.companies,
      employees: workspace.employees === null || people.error || people.count === null
        ? null : Math.max(workspace.employees, people.count),
    }, counts: Object.fromEntries(counts) as Counts,
  };
}

export function ProfileOverview() {
  const { user, profile } = useAuth();
  const [data, setData] = useState<Awaited<ReturnType<typeof loadOverview>>>();
  const [failed, setFailed] = useState(false);
  const orgId = profile?.organization_id ?? null;
  const userId = user?.id;
  useEffect(() => {
    setData(undefined);
    setFailed(false);
    if (!userId) return;
    let active = true;
    void loadOverview(userId, orgId).then(result => { if (active) setData(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [userId, orgId]);

  const counts = data?.counts;
  const companies = data?.workspace.companies ?? null;
  const employees = data?.workspace.employees ?? null;
  return (
    <div className="min-w-0 space-y-4">
      <SectionHeader title="Genel Bakış" />
      <OperationMetrics loading={!data && !failed} items={[
        { title: "Aktif firmalar", value: companies, icon: Building2, to: "/profile?tab=companies" },
        { title: "Çalışanlar", value: employees, icon: Users, to: "/profile?tab=employees" },
        { title: "DÖF kayıtları", value: counts?.capa_records ?? null, icon: AlertTriangle, to: "/capa" },
        { title: "Periyodik kontroller", value: counts?.periodic_controls ?? null, icon: CalendarDays, to: "/periodic-controls" },
        { title: "Kurul toplantıları", value: counts?.board_meetings ?? null, icon: ShieldCheck, to: "/board-meetings" },
        { title: "Raporlar", value: counts?.reports ?? null, icon: ClipboardList, to: "/profile?tab=reports" },
        { title: "Eğitim kayıtları", value: counts?.trainings ?? null, icon: GraduationCap, to: "/profile?tab=trainings" },
        { title: "Evraklar", value: counts?.company_documents ?? null, icon: FileText, to: "/profile?tab=documents" },
      ]} />
      <ScopeNotice companies={companies} employees={employees} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="min-w-0 space-y-3 p-4">
          <SectionHeader title="Son firmalar" icon={Building2} />
          {data?.companies?.map(company => <Link className="block border-t pt-3 text-sm hover:text-primary" to="/profile?tab=companies" key={company.id}>
            <strong>{company.name}</strong>
          </Link>)}
          {!data?.companies?.length && <p className="text-sm text-muted-foreground">{failed || data?.companies === null ? "Veri alınamadı" : data ? "Firma bulunamadı." : "Yükleniyor…"}</p>}
        </Card>
        <Card className="space-y-3 p-4">
          <SectionHeader title="Çalışanlar" icon={Users} description="Ada göre ilk beş kayıt" />
          {data?.employees?.map(employee => <Link className="block border-t pt-3 text-sm hover:text-primary" to="/profile?tab=employees" key={employee.id}>
            <strong>{employee.full_name || [employee.first_name, employee.last_name].filter(Boolean).join(" ")}</strong>
            <span className="block text-xs text-muted-foreground">{employee.job_title}</span>
          </Link>)}
          {!data?.employees?.length && <p className="text-sm text-muted-foreground">{failed || data?.employees === null ? "Veri alınamadı" : data ? "Çalışan bulunamadı." : "Yükleniyor…"}</p>}
        </Card>
      </div>
    </div>
  );
}

export default ProfileOverview;
