export type IncidentPickerMode = "date" | "time";

export function incidentDateValue(value: string, now = new Date()) {
  const parsed = value ? new Date(value) : now;
  return Number.isFinite(parsed.getTime()) ? parsed : now;
}

export function mergeIncidentDate(
  currentValue: string,
  selected: Date,
  mode: IncidentPickerMode,
  now = new Date(),
) {
  const next = new Date(incidentDateValue(currentValue, now));
  if (mode === "date") {
    next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
  } else {
    next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
  }
  return next.toISOString();
}

export function displayIncidentDate(value: string) {
  if (!value) return "Seçilmedi";
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short" })
    : "Geçersiz tarih";
}
