export type SupabaseServiceIncident = {
  unavailable: boolean;
  title: string;
  description: string;
  action: string;
  statusCode?: number;
  source?: string;
  updatedAt: number;
};

type Listener = (incident: SupabaseServiceIncident) => void;

const DEFAULT_INCIDENT: SupabaseServiceIncident = {
  unavailable: false,
  title: "",
  description: "",
  action: "",
  updatedAt: 0,
};

const USER_FACING_SERVICE_ERROR = {
  title: "Veri servisine şu anda ulaşılamıyor",
  description:
    "Kayıtlar, oturum bilgileri veya rapor ekranları geçici olarak açılamıyor. Bu durum genellikle kısa süre içinde düzelir.",
  action: "Birkaç dakika sonra yeniden deneyin. Sorun devam ederse destek ekibine bildirin.",
};

let incidentState: SupabaseServiceIncident = DEFAULT_INCIDENT;
const listeners = new Set<Listener>();
let consecutiveCriticalFailures = 0;

const SERVICE_DOWN_STATUSES = new Set([500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526]);
const CRITICAL_FAILURE_THRESHOLD = 2;

function emit(next: SupabaseServiceIncident) {
  incidentState = next;
  listeners.forEach((listener) => listener(next));
}

export function getSupabaseIncident() {
  return incidentState;
}

export function subscribeSupabaseIncident(listener: Listener) {
  listeners.add(listener);
  listener(incidentState);
  return () => {
    listeners.delete(listener);
  };
}

export function reportSupabaseIncident(input: {
  source?: string;
  statusCode?: number;
  description?: string;
}) {
  consecutiveCriticalFailures += 1;
  if (consecutiveCriticalFailures < CRITICAL_FAILURE_THRESHOLD && input.statusCode !== 503) {
    return;
  }

  emit({
    unavailable: true,
    title: USER_FACING_SERVICE_ERROR.title,
    description: USER_FACING_SERVICE_ERROR.description,
    action: USER_FACING_SERVICE_ERROR.action,
    statusCode: input.statusCode,
    source: input.source,
    updatedAt: Date.now(),
  });
}

export function clearSupabaseIncident() {
  consecutiveCriticalFailures = 0;
  if (!incidentState.unavailable) return;
  emit({
    ...DEFAULT_INCIDENT,
    updatedAt: Date.now(),
  });
}

export function isSupabaseServiceError(statusCode?: number) {
  return typeof statusCode === "number" && SERVICE_DOWN_STATUSES.has(statusCode);
}

export function isSupabaseNetworkFailure(error: unknown) {
  if (error && typeof error === "object" && (error as { name?: string }).name === "AbortError") {
    return false;
  }
  const text = String((error as { message?: string })?.message || error || "").toLowerCase();
  return (
    text.includes("failed to fetch") ||
    text.includes("load failed") ||
    text.includes("networkerror") ||
    text.includes("network request failed") ||
    text.includes("err_failed")
  );
}

export function isSupabaseUrl(value: string) {
  return value.includes(".supabase.co/");
}

export function isPlatformCriticalUrl(value: string) {
  return (
    isSupabaseUrl(value) &&
    (value.includes("/auth/v1/") || value.includes("/rest/v1/") || value.includes("/storage/v1/"))
  );
}

export function isEdgeFunctionUrl(value: string) {
  return isSupabaseUrl(value) && value.includes("/functions/v1/");
}

export function resetSupabaseIncidentForTests() {
  consecutiveCriticalFailures = 0;
  incidentState = DEFAULT_INCIDENT;
}
