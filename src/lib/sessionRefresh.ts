import { saveIntendedRoute } from "@/lib/navigationPersistence";
import { structuredLog } from "@/lib/structuredLog";

const SESSION_EXPIRED_EVENT = "isgvizyon:session-expired";

let refreshInFlight: Promise<boolean> | null = null;
let redirecting = false;

export function getSessionExpiredEventName() {
  return SESSION_EXPIRED_EVENT;
}

export async function singleFlightRefresh(refresh: () => Promise<boolean>) {
  if (!refreshInFlight) {
    refreshInFlight = refresh()
      .catch((error) => {
        structuredLog("warn", "session_refresh_failed", {
          reason: error instanceof Error ? error.message : "unknown",
        });
        return false;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export function redirectToSignInForExpiredSession() {
  if (typeof window === "undefined" || redirecting) return;
  const path = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (window.location.pathname.startsWith("/auth") || window.location.pathname.startsWith("/landing")) {
    return;
  }

  redirecting = true;
  saveIntendedRoute(path);
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
  structuredLog("warn", "session_expired_redirect", { route: window.location.pathname });
  window.location.assign("/auth?reason=session_expired");
}

export function resetSessionRedirectGuard() {
  redirecting = false;
}
