import { supabase } from "@/lib/supabase";
import { AppError, toAppError } from "@/lib/errors";
import { INSPECTION_BUCKET, parseTemplateFields } from "@/lib/inspectionRules";
import type { InspectionDetail, InspectionFilters, InspectionListItem, InspectionTemplate } from "@/types/inspection";
import type { PageResult } from "@/types/directory";

const LIST_COLUMNS = "id, inspection_number, company_id, template_id, location_name, equipment_category, inspection_date, inspector_name, status, risk_level, completed_at, created_at";
const DETAIL_COLUMNS = `${LIST_COLUMNS}, answers, media_urls, notes`;
const safeSearch = (value: string) => value.trim().replace(/[%_,()]/g, " ").replace(/\s+/g, " ").slice(0, 80);

async function names(items: Array<{ company_id: string | null; template_id: string | null }>, workspaceId: string) {
  const companyIds = [...new Set(items.map((x) => x.company_id).filter(Boolean))] as string[];
  const templateIds = [...new Set(items.map((x) => x.template_id).filter(Boolean))] as string[];
  const [companies, templates] = await Promise.all([
    companyIds.length ? supabase.from("companies").select("id,name").eq("organization_id", workspaceId).in("id", companyIds) : Promise.resolve({ data: [], error: null }),
    templateIds.length ? supabase.from("inspection_templates").select("id,title").eq("org_id", workspaceId).in("id", templateIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (companies.error || templates.error) throw toAppError(companies.error || templates.error, "Denetim ilişkileri yüklenemedi.");
  return { companies: new Map((companies.data ?? []).map((x) => [x.id, x.name])), templates: new Map((templates.data ?? []).map((x) => [x.id, x.title])) };
}

export async function listInspections(workspaceId: string, filters: InspectionFilters, page: number, signal?: AbortSignal): Promise<PageResult<InspectionListItem>> {
  const pageSize = 20; const from = page * pageSize;
  let query = supabase.from("inspections").select(LIST_COLUMNS, { count: "exact" }).eq("org_id", workspaceId).order("created_at", { ascending: false }).range(from, from + pageSize - 1);
  if (filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.companyId) query = query.eq("company_id", filters.companyId);
  const search = safeSearch(filters.search); if (search) query = query.or(`location_name.ilike.%${search}%,inspection_number.ilike.%${search}%`);
  if (signal) query = query.abortSignal(signal); const { data, error, count } = await query;
  if (error) throw toAppError(error, "Denetimler yüklenemedi."); const rows = (data ?? []) as Omit<InspectionListItem, "company_name" | "template_title">[]; const related = await names(rows, workspaceId);
  const items = rows.map((x) => ({ ...x, company_name: x.company_id ? related.companies.get(x.company_id) ?? null : null, template_title: x.template_id ? related.templates.get(x.template_id) ?? null : null }));
  return { items, page, pageSize, total: count ?? items.length, hasMore: from + pageSize < (count ?? items.length) };
}
export async function getInspection(workspaceId: string, id: string, signal?: AbortSignal): Promise<InspectionDetail> {
  let query = supabase.from("inspections").select(DETAIL_COLUMNS).eq("org_id", workspaceId).eq("id", id); if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle(); if (error) throw toAppError(error, "Denetim yüklenemedi."); if (!data) throw new AppError("not_found", "Denetim bulunamadı veya erişim yetkiniz yok.", 404);
  const related = await names([data], workspaceId); const media = Array.isArray(data.media_urls) ? data.media_urls.filter((x): x is string => typeof x === "string") : [];
  const signed = await Promise.all(media.map(async (value) => { const path = value.startsWith("storage://") ? decodeURIComponent(value.replace("storage://inspection-photos/", "")) : value; const { data: url } = await supabase.storage.from(INSPECTION_BUCKET).createSignedUrl(path, 900); return url?.signedUrl ?? ""; }));
  return { ...(data as unknown as InspectionDetail), answers: (data.answers && typeof data.answers === "object" ? data.answers : {}) as Record<string, unknown>, media_urls: media, signed_media_urls: signed.filter(Boolean), company_name: data.company_id ? related.companies.get(data.company_id) ?? null : null, template_title: data.template_id ? related.templates.get(data.template_id) ?? null : null };
}
export async function listInspectionTemplates(workspaceId: string): Promise<InspectionTemplate[]> {
  const { data, error } = await supabase.from("inspection_templates").select("id,title,description,fields_json").eq("org_id", workspaceId).eq("is_active", true).order("title");
  if (error) throw toAppError(error, "Denetim şablonları yüklenemedi."); return (data ?? []).map((x) => ({ id: x.id, title: x.title, description: x.description, fields: parseTemplateFields(x.fields_json) }));
}
export async function listInspectionCompanies(workspaceId: string) { const { data, error } = await supabase.from("companies").select("id,name").eq("organization_id", workspaceId).eq("is_active", true).order("name").limit(100); if (error) throw toAppError(error, "Firmalar yüklenemedi."); return data ?? []; }
export async function submitInspection(input: { clientMutationId: string; companyId: string; templateId: string; locationName: string; inspectionDate: string; answers: Record<string, unknown>; notes: string; mediaPaths: string[] }) {
  const { data, error } = await supabase.rpc("submit_mobile_inspection", { p_client_mutation_id: input.clientMutationId, p_company_id: input.companyId, p_template_id: input.templateId, p_location_name: input.locationName, p_inspection_date: input.inspectionDate, p_answers: input.answers, p_notes: input.notes || null, p_media_paths: input.mediaPaths });
  if (error) { const message = String(error.message).toLowerCase(); if (message.includes("limit")) throw new AppError("limit", "Aylık denetim limitiniz doldu.", 403); throw toAppError(error, "Denetim gönderilemedi."); }
  return data as { inspectionId: string; inspectionNumber: string; alreadyExisted: boolean };
}
