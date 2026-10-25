import { supabase } from "@/lib/supabase";
import { AppError, toAppError } from "@/lib/errors";
import type { PageResult } from "@/types/directory";
import type { IncidentDetail, IncidentDraft, IncidentFilters, IncidentListItem } from "@/types/incident";

const clean = (value: string) => value.trim().replace(/[%_,()]/g, " ").replace(/\s+/g, " ").slice(0, 80);

export async function listIncidentCompanies(workspaceId: string) {
  const { data, error } = await supabase.from("isgkatip_companies").select("id,company_name").eq("org_id", workspaceId).eq("is_deleted", false).eq("is_osgb_managed", true).order("company_name").limit(100);
  if (error) throw toAppError(error, "Firmalar yüklenemedi.");
  return (data ?? []) as Array<{ id: string; company_name: string }>;
}

export async function listIncidentEmployees(companyId: string) {
  const { data, error } = await supabase.rpc("list_mobile_incident_employees", { p_company_id: companyId });
  if (error) throw toAppError(error, "Çalışanlar yüklenemedi.");
  return (data ?? []) as Array<{ id: string; full_name: string; job_title: string | null; department: string | null }>;
}

export async function listIncidents(filters: IncidentFilters, page: number): Promise<PageResult<IncidentListItem>> {
  const pageSize = 20;
  const offset = page * pageSize;
  const { data, error } = await supabase.rpc("list_mobile_incidents", {
    p_search: clean(filters.search) || null,
    p_type: filters.type === "all" ? null : filters.type,
    p_status: filters.status === "all" ? null : filters.status,
    p_company_id: filters.companyId,
    p_from: filters.from,
    p_to: filters.to,
    p_offset: offset,
    p_limit: pageSize,
  });
  if (error) throw toAppError(error, "Olay kayıtları yüklenemedi.");
  const items = (data ?? []) as IncidentListItem[];
  const total = items[0]?.total_count ?? 0;
  return { items, total, page, pageSize, hasMore: offset + pageSize < total };
}

export async function getIncident(incidentId: string): Promise<IncidentDetail> {
  const { data, error } = await supabase.rpc("get_mobile_incident", { p_incident_id: incidentId });
  if (error) throw toAppError(error, "Olay kaydı yüklenemedi.");
  if (!data) throw new AppError("not_found", "Olay bulunamadı veya bu kayıt için yetkiniz yok.", 404);
  const detail = data as IncidentDetail;
  detail.attachments = await Promise.all((detail.attachments ?? []).map(async (file) => {
    const { data: signed } = await supabase.storage.from("incident-files").createSignedUrl(file.storage_path, 600);
    return { ...file, signed_url: signed?.signedUrl ?? null };
  }));
  return detail;
}

export async function submitIncident(draft: IncidentDraft, paths: string[]) {
  const { data, error } = await supabase.rpc("create_mobile_incident", {
    p_company_id: draft.companyId,
    p_incident_type: draft.incidentType,
    p_title: draft.title.trim(),
    p_description: draft.description.trim(),
    p_incident_date: draft.incidentDate,
    p_location: draft.location.trim() || null,
    p_latitude: draft.latitude,
    p_longitude: draft.longitude,
    p_accuracy_m: draft.accuracyM,
    p_affected_employee_id: draft.incidentType === "work_accident" ? draft.affectedEmployeeId : null,
    p_affected_person: draft.incidentType === "work_accident" ? draft.affectedPerson.trim() || null : null,
    p_witness_employee_ids: draft.witnessEmployeeIds,
    p_witness_names: draft.witnessNames.trim() || null,
    p_dangerous_condition: draft.incidentType === "near_miss" ? draft.dangerousCondition.trim() : null,
    p_possible_outcome: draft.incidentType === "near_miss" ? draft.possibleOutcome.trim() || null : null,
    p_immediate_action: draft.immediateAction.trim() || null,
    p_corrective_action: draft.correctiveAction.trim() || null,
    p_injury_present: draft.incidentType === "work_accident" ? draft.injuryPresent : false,
    p_first_aid_provided: draft.incidentType === "work_accident" ? draft.firstAidProvided : false,
    p_transferred_to_health_facility: draft.incidentType === "work_accident" ? draft.transferredToHealthFacility : false,
    p_incapacity_known: draft.incidentType === "work_accident" ? draft.incapacityKnown : false,
    p_file_paths: paths,
    p_client_mutation_id: draft.clientMutationId,
  });
  if (error) throw toAppError(error, "Olay bildirimi gönderilemedi.");
  return data as { incidentId: string; incidentNumber: string };
}

