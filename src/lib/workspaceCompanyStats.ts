import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/serverPagination";

const db = supabase as unknown as { from(table: string): {
  select(columns: string, options?: { count: "exact"; head: true }): CountQuery;
} };
interface CountQuery extends PromiseLike<{ count: number | null; error: { message?: string } | null; data: unknown[] | null }> {
  eq(key: string, value: string | boolean): CountQuery;
  in(key: string, values: string[]): CountQuery;
  range(from: number, to: number): CountQuery;
}

export type WorkspaceCompanyStats = {
  companies: number | null;
  employees: number | null;
};

async function safeCount(table: string, apply: (query: CountQuery) => CountQuery) {
  try {
    let query = db.from(table).select("id", { count: "exact", head: true });
    if (apply) query = apply(query);
    const { count, error } = await query;
    if (error) throw error;
    return count;
  } catch (error) {
    console.warn(`[workspaceCompanyStats] ${table} sayısı alınamadı`, error);
    return null;
  }
}

async function safeEmployeeCount(companyIds: string[]) {
  if (companyIds.length === 0) return 0;
  try {
    const { count, error } = await db
      .from("employees")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true)
      .in("company_id", companyIds);
    if (error) throw error;
    return count;
  } catch (error) {
    console.warn("[workspaceCompanyStats] çalışan sayısı alınamadı", error);
    return null;
  }
}

export async function loadWorkspaceCompanyStats(
  orgId?: string | null,
  userId?: string | null,
): Promise<WorkspaceCompanyStats> {
  const ownCompaniesQuery = async () => {
    try {
      return await fetchAllRows<{ id: string; employee_count?: number | null }>((from, to) => {
        let query = db.from("companies").select("id,employee_count").eq("is_active", true).range(from, to);
        if (orgId) query = query.eq("organization_id", orgId);
        else if (userId) query = query.eq("user_id", userId);
        return query;
      });
    } catch (error) {
      console.warn("[workspaceCompanyStats] companies alınamadı", error);
      return null;
    }
  };

  const [ownCompanies, osgbCompanyCount, osgbEmployeeCount] = await Promise.all([
    ownCompaniesQuery(),
    orgId
      ? safeCount("isgkatip_companies", (query) => query.eq("org_id", orgId).eq("is_deleted", false))
      : Promise.resolve(0),
    orgId
      ? safeCount("osgb_company_employees", (query) => query.eq("organization_id", orgId))
      : Promise.resolve(0),
  ]);

  const ownEmployeeCount = await safeEmployeeCount((ownCompanies ?? []).map((company) => company.id));
  const ownCompanyEmployeeSum = (ownCompanies ?? []).reduce(
    (sum, company) => sum + (typeof company.employee_count === "number" ? company.employee_count : 0),
    0,
  );

  return {
    companies: !ownCompanies || osgbCompanyCount === null ? null : Math.max(ownCompanies.length, osgbCompanyCount),
    employees: !ownCompanies || ownEmployeeCount === null || osgbEmployeeCount === null ? null : Math.max(ownEmployeeCount, osgbEmployeeCount, ownCompanyEmployeeSum),
  };
}
