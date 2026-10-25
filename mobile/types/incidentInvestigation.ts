export type TimelinePhase = "pre_incident" | "incident" | "initial_response" | "follow_up";
export type RootCauseCategory = "human_error" | "unsafe_condition" | "training_gap" | "process_gap" | "equipment_failure" | "environmental_factor" | "contractor_issue" | "other";

export type InvestigationTimeline = { id: string; phase: TimelinePhase; description: string; source_name: string | null; occurred_at: string | null; created_at: string };
export type InvestigationFinding = { id: string; observation: string; classification: RootCauseCategory | null; work_area: string | null; evidence_attachment_ids: string[]; risk_id: string | null; capa_id: string | null; created_at: string };
export type InvestigationAction = { id: string; action_title: string; description: string | null; action_type: string | null; assigned_user_id: string | null; owner_name: string | null; due_date: string | null; priority: "Kritik" | "Yüksek" | "Orta" | "Düşük"; status: "open" | "in_progress" | "completed" | "cancelled"; is_mandatory: boolean; version: number };
export type InvestigationPermissions = { can_investigate: boolean; can_manage_actions: boolean; can_close: boolean; can_reopen: boolean; can_convert: boolean; can_view_health: boolean; can_view_witnesses: boolean };
export type IncidentInvestigation = {
  incident_id: string; incident_number: string; incident_type: "work_accident" | "near_miss"; title: string; company_name: string;
  status: "open" | "investigating" | "action_required" | "closed"; version: number; reviewer_name: string | null;
  investigation_summary: string | null; direct_cause: string | null; contributing_cause: string | null; root_cause: string | null;
  root_cause_category: RootCauseCategory | null; five_whys: Array<{ question: string; answer: string }>;
  ishikawa: Record<"man" | "machine" | "method" | "material" | "measurement" | "environment", string[]>;
  timeline: InvestigationTimeline[]; findings: InvestigationFinding[]; actions: InvestigationAction[]; permissions: InvestigationPermissions;
};

export type InvestigationDraft = {
  incidentId: string; userId: string; workspaceId: string; summary: string; directCause: string; contributingCause: string; rootCause: string;
  rootCauseCategory: RootCauseCategory | ""; fiveWhys: Array<{ question: string; answer: string }>; updatedAt: string;
};

export const ROOT_CAUSE_CATEGORIES: Array<{ value: RootCauseCategory; label: string }> = [
  { value: "human_error", label: "İnsan" }, { value: "unsafe_condition", label: "Güvensiz koşul" }, { value: "training_gap", label: "Eğitim eksikliği" },
  { value: "process_gap", label: "Yöntem / prosedür" }, { value: "equipment_failure", label: "Ekipman" }, { value: "environmental_factor", label: "Çevre" },
  { value: "contractor_issue", label: "Yüklenici" }, { value: "other", label: "Diğer" },
];

export function validateCauseDraft(draft: InvestigationDraft) {
  const errors: string[] = [];
  if (draft.directCause.trim().length < 3) errors.push("Doğrudan neden açıklanmalıdır.");
  if (draft.rootCause.trim().length < 3) errors.push("Kök neden açıklanmalıdır.");
  if (!draft.rootCauseCategory) errors.push("Kök neden kategorisi seçilmelidir.");
  const chain = draft.fiveWhys.filter((item) => item.question.trim() || item.answer.trim());
  if (chain.some((item) => item.question.trim().length < 3 || item.answer.trim().length < 3)) errors.push("5 Neden zincirindeki her adım anlamlı bir soru ve cevap içermelidir.");
  return errors;
}

export function canCloseInvestigation(actions: InvestigationAction[]) {
  return !actions.some((action) => action.is_mandatory && action.status !== "completed" && action.status !== "cancelled");
}
