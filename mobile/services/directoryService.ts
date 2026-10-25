import { supabase } from "@/lib/supabase";
import { AppError, toAppError } from "@/lib/errors";
import type { CompanyDetail, CompanySummary, DirectoryFilters, EmployeeDetail, EmployeeSummary, PageResult } from "@/types/directory";

export const DIRECTORY_PAGE_SIZE = 20;
export const COMPANY_LIST_COLUMNS = "id, name, is_active, city, industry, industry_sector, hazard_class, employee_count, updated_at";
export const COMPANY_DETAIL_COLUMNS = `${COMPANY_LIST_COLUMNS}, address, phone, email, created_at`;
export const EMPLOYEE_LIST_COLUMNS = "id, company_id, first_name, last_name, full_name, job_title, department, is_active, start_date, updated_at";
export const EMPLOYEE_DETAIL_COLUMNS = `${EMPLOYEE_LIST_COLUMNS}, email, phone, employment_type, end_date, created_at`;

function safeSearch(value: string) {
  return value.trim().replace(/[%_,()]/g, " ").replace(/\s+/g, " ").slice(0, 80);
}

function pageRange(page: number, pageSize = DIRECTORY_PAGE_SIZE) {
  const safePage = Math.max(0, Math.trunc(page));
  const safeSize = Math.min(50, Math.max(1, Math.trunc(pageSize)));
  const from = safePage * safeSize;
  return { safePage, safeSize, from, to: from + safeSize - 1 };
}

function result<T>(items: T[], total: number | null, page: number, pageSize: number): PageResult<T> {
  const count = total ?? items.length;
  return { items, total: count, page, pageSize, hasMore: (page + 1) * pageSize < count };
}

function notFound(entity: "Firma" | "Çalışan") {
  return new AppError("not_found", `${entity} bulunamadı veya bu kayıt için erişim yetkiniz yok.`, 404);
}

export async function listCompanies(workspaceId: string, filters: DirectoryFilters, page: number, signal?: AbortSignal): Promise<PageResult<CompanySummary>> {
  const { safePage, safeSize, from, to } = pageRange(page);
  let query = supabase.from("companies").select(COMPANY_LIST_COLUMNS, { count: "exact" })
    .eq("organization_id", workspaceId).order("updated_at", { ascending: false }).range(from, to);
  const search = safeSearch(filters.search);
  if (search) query = query.ilike("name", `%${search}%`);
  if (filters.status !== "all") query = query.eq("is_active", filters.status === "active");
  if (signal) query = query.abortSignal(signal);
  const { data, error, count } = await query;
  if (error) throw toAppError(error, "Firmalar yüklenemedi.");
  return result((data ?? []) as CompanySummary[], count, safePage, safeSize);
}

export async function getCompany(workspaceId: string, companyId: string, signal?: AbortSignal): Promise<CompanyDetail> {
  let query = supabase.from("companies").select(COMPANY_DETAIL_COLUMNS)
    .eq("id", companyId).eq("organization_id", workspaceId);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  if (error) throw toAppError(error, "Firma bilgileri yüklenemedi.");
  if (!data) throw notFound("Firma");
  return data as CompanyDetail;
}

export async function listCompanyEmployees(workspaceId: string, companyId: string, filters: DirectoryFilters, page: number, signal?: AbortSignal): Promise<PageResult<EmployeeSummary>> {
  await getCompany(workspaceId, companyId, signal);
  const { safePage, safeSize, from, to } = pageRange(page);
  let query = supabase.from("employees").select(EMPLOYEE_LIST_COLUMNS, { count: "exact" })
    .eq("company_id", companyId).order("first_name", { ascending: true }).order("id", { ascending: true }).range(from, to);
  const search = safeSearch(filters.search);
  if (search) query = query.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,full_name.ilike.%${search}%`);
  if (filters.status !== "all") query = query.eq("is_active", filters.status === "active");
  if (signal) query = query.abortSignal(signal);
  const { data, error, count } = await query;
  if (error) throw toAppError(error, "Çalışanlar yüklenemedi.");
  return result((data ?? []) as EmployeeSummary[], count, safePage, safeSize);
}

export async function getEmployee(workspaceId: string, employeeId: string, signal?: AbortSignal): Promise<EmployeeDetail> {
  let employeeQuery = supabase.from("employees").select(EMPLOYEE_DETAIL_COLUMNS).eq("id", employeeId);
  if (signal) employeeQuery = employeeQuery.abortSignal(signal);
  const { data: employee, error } = await employeeQuery.maybeSingle();
  if (error) throw toAppError(error, "Çalışan bilgileri yüklenemedi.");
  if (!employee) throw notFound("Çalışan");
  const company = await getCompany(workspaceId, String(employee.company_id), signal);
  return { ...(employee as Omit<EmployeeDetail, "company_name">), company_name: company.name };
}

