import type { AiCapaPriority, EditableAiCapaSuggestion } from "@/types/aiCapa";

export type AiCapaCompany = { id: string; name: string };

export function chooseInitialCompany(companies: AiCapaCompany[], preferredId?: string | null) {
  if (companies.length === 1) return companies[0] ?? null;
  return companies.find((company) => company.id === preferredId) ?? null;
}

export function aiConfidenceLabel(value: number) {
  if (value < 0.4) return "Düşük AI güveni";
  if (value < 0.75) return "Orta AI güveni";
  return "Yüksek AI güveni";
}

export function dateAfterDays(days: number, now = new Date()) {
  const result = new Date(now);
  result.setDate(result.getDate() + days);
  return result.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
}

export function applyCommonAssignment(
  suggestions: EditableAiCapaSuggestion[], assignedUserId: string, deadline: string, priority?: AiCapaPriority | null,
) {
  return suggestions.map((suggestion) => suggestion.selected ? {
    ...suggestion,
    assignedUserId,
    deadline,
    suggestedPriority: priority ?? suggestion.suggestedPriority,
  } : suggestion);
}

export function hasValidSelectedSuggestions(suggestions: EditableAiCapaSuggestion[]) {
  const selected = suggestions.filter((suggestion) => suggestion.selected);
  return selected.length > 0 && selected.every((suggestion) =>
    suggestion.findingDescription.trim().length >= 3
    && suggestion.riskDescription.trim().length >= 3
    && suggestion.correctiveAction.trim().length >= 3,
  );
}
