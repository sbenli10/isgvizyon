import type { InspectionField } from "@/types/inspection";
import type { CapaPriority, NonConformity, RiskClass } from "@/types/riskCapa";

export const RISK_FEATURE_KEY = "risk_assessments.count";
export const CAPA_FEATURE_KEY = "capa.count";
export const RISK_PHOTO_BUCKET = "risk-item-photos";
export const CAPA_EVIDENCE_BUCKET = "capa-evidence";
export const MAX_MOBILE_EVIDENCE_BYTES = 5 * 1024 * 1024;
export const FINE_KINNEY = {
  probability: [10, 6, 3, 1, 0.5, 0.2],
  frequency: [10, 6, 3, 2, 1, 0.5],
  severity: [100, 40, 15, 7, 3, 1],
} as const;
export const CAPA_PRIORITIES: CapaPriority[] = ["Kritik", "Yüksek", "Orta", "Düşük"];

export function calculateRiskScore(probability: number, frequency: number, severity: number) { return probability * frequency * severity; }
export function getRiskClass(score: number): RiskClass { if (score > 400) return "Çok Yüksek"; if (score >= 200) return "Yüksek"; if (score >= 70) return "Önemli"; if (score >= 20) return "Olası"; return "Kabul Edilebilir"; }
export function findNonConformities(fields: InspectionField[], answers: Record<string, unknown>, evidenceUrls: string[] = []): NonConformity[] {
  return fields.filter((field) => field.type === "compliance-switch" && answers[field.id] === false).map((field) => ({ fieldId: field.id, title: field.label, answer: false, note: typeof answers[`${field.id}_note`] === "string" ? String(answers[`${field.id}_note`]) : null, evidenceUrls, activeCapaId: null, riskItemId: null }));
}
export function validFutureDeadline(value: string, today = new Date().toISOString().slice(0, 10)) { return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= today; }
