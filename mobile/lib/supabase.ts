import "react-native-url-polyfill/auto";
import { AppState, type AppStateStatus } from "react-native";
import { createClient } from "@supabase/supabase-js";
import { secureStorage } from "./secureStorage";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const publishableKey = (
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
)?.trim();

export const environmentError = !url || !publishableKey
  ? "Mobil geliştirme ortamı yapılandırılmadı. .env dosyasındaki Supabase public değerlerini kontrol edin."
  : null;

const safeUrl = url || "https://invalid.local";
const safeKey = publishableKey || "missing-public-key";

export const supabase = createClient(safeUrl, safeKey, {
  auth: {
    storage: secureStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

let appStateSubscription: { remove: () => void } | null = null;
export function startAuthRefreshLifecycle() {
  if (appStateSubscription) return () => undefined;
  const update = (state: AppStateStatus) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  };
  update(AppState.currentState);
  appStateSubscription = AppState.addEventListener("change", update);
  return () => {
    appStateSubscription?.remove();
    appStateSubscription = null;
    supabase.auth.stopAutoRefresh();
  };
}
