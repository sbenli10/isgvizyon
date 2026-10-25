export type GuardPhase = "initializing" | "unauthenticated" | "profile_loading" | "profile_missing" | "pending" | "suspended" | "active" | "organization_required" | "ready" | "error";
export function resolveProtectedDestination(phase: GuardPhase) {
  if (phase === "unauthenticated") return "/(auth)/giris";
  if (phase === "suspended") return "/(app)/yetkisiz";
  if (phase === "profile_missing" || phase === "pending") return "/(app)/hesap-beklemede";
  if (phase === "organization_required") return "/(app)/organizasyon-sec";
  if (phase === "error") return "/(app)/hata";
  if (phase === "ready") return "/(app)/(tabs)";
  return null;
}
