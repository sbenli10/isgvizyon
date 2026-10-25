export type IncidentType = "work_accident" | "near_miss";
export type IncidentStatus = "open" | "investigating" | "action_required" | "closed";
export type IncidentSeverity = "low" | "medium" | "high" | "critical";

export type IncidentFilters = {
  search: string;
  type: IncidentType | "all";
  status: IncidentStatus | "all";
  companyId: string | null;
  from: string | null;
  to: string | null;
};

export type IncidentListItem = {
  id: string;
  incident_number: string;
  incident_type: IncidentType;
  title: string;
  company_id: string;
  company_name: string;
  incident_date: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  affected_person_summary: string | null;
  responsible_name: string | null;
  requires_notification: boolean;
  official_notification_status: "not_required" | "reminder_only";
  next_action_at: string | null;
  total_count: number;
};

export type IncidentAttachment = {
  id: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  category: "photo" | "document";
  storage_path: string;
  signed_url?: string | null;
};

export type IncidentDetail = IncidentListItem & {
  description: string;
  location: string | null;
  immediate_action: string | null;
  corrective_action: string | null;
  reported_by: string | null;
  witnesses: Array<{ id: string; display_name: string; statement: string | null }>;
  attachments: IncidentAttachment[];
  activity: Array<{ id: string; event_type: string; created_at: string; actor_name: string | null }>;
  health: null | {
    injury_present: boolean;
    first_aid_provided: boolean;
    transferred_to_health_facility: boolean;
    incapacity_known: boolean;
  };
  can_view_private: boolean;
};

export type IncidentDraftFile = {
  id: string;
  localUri: string;
  fileName: string;
  mimeType: "image/jpeg" | "application/pdf";
  size: number;
  category: "photo" | "document";
  uploadedPath: string | null;
};

export type IncidentDraft = {
  id: string;
  clientMutationId: string;
  userId: string;
  workspaceId: string;
  step: number;
  incidentType: IncidentType;
  companyId: string;
  incidentDate: string;
  title: string;
  description: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  affectedEmployeeId: string | null;
  affectedPerson: string;
  witnessEmployeeIds: string[];
  witnessNames: string;
  dangerousCondition: string;
  possibleOutcome: string;
  immediateAction: string;
  correctiveAction: string;
  injuryPresent: boolean;
  firstAidProvided: boolean;
  transferredToHealthFacility: boolean;
  incapacityKnown: boolean;
  files: IncidentDraftFile[];
  updatedAt: string;
};

export const emptyIncidentDraft = (userId: string, workspaceId: string, id: string): IncidentDraft => ({
  id,
  clientMutationId: id,
  userId,
  workspaceId,
  step: 1,
  incidentType: "near_miss",
  companyId: "",
  incidentDate: "",
  title: "",
  description: "",
  location: "",
  latitude: null,
  longitude: null,
  accuracyM: null,
  affectedEmployeeId: null,
  affectedPerson: "",
  witnessEmployeeIds: [],
  witnessNames: "",
  dangerousCondition: "",
  possibleOutcome: "",
  immediateAction: "",
  correctiveAction: "",
  injuryPresent: false,
  firstAidProvided: false,
  transferredToHealthFacility: false,
  incapacityKnown: false,
  files: [],
  updatedAt: new Date().toISOString(),
});

export function validateIncidentDraft(draft: IncidentDraft, now = new Date()) {
  const errors: string[] = [];
  if (!draft.companyId) errors.push("Firma seçilmelidir.");
  if (!draft.incidentDate) errors.push("Olay tarihi ve saati zorunludur.");
  const occurred = new Date(draft.incidentDate);
  if (!Number.isFinite(occurred.getTime())) errors.push("Olay tarihi geçersizdir.");
  else if (occurred.getTime() > now.getTime() + 60_000) errors.push("Gelecekteki bir olay bildirilemez.");
  if (draft.title.trim().length < 3) errors.push("Olay başlığı en az 3 karakter olmalıdır.");
  if (draft.description.trim().length < 10) errors.push("Olay açıklaması en az 10 karakter olmalıdır.");
  if (draft.incidentType === "near_miss" && draft.dangerousCondition.trim().length < 3) errors.push("Tehlikeli durum veya davranış açıklanmalıdır.");
  if (draft.incidentType === "work_accident" && !draft.affectedEmployeeId && draft.affectedPerson.trim().length < 3) errors.push("Kazadan etkilenen kişi belirtilmelidir.");
  return errors;
}

