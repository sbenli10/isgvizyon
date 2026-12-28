import { QueryClient } from "@tanstack/react-query";
import { clearPageSessionCache } from "@/lib/pageSessionCache";

/**
 * Standardized cache freshness windows separating static reference catalogs
 * from live tenant operational and authorization-sensitive data.
 */
export const QUERY_STALE_TIMES = {
  /** Authorization, active subscription entitlements, AI quota checks */
  criticalLive: 0,
  /** Notifications, billing overview, dashboard summary */
  operationalShort: 60 * 1000,
  /** Company lists, employee directories, OSGB operational panels */
  operationalMedium: 2 * 60 * 1000,
  /** Plan catalog, training categories, risk library templates */
  catalog: 10 * 60 * 1000,
  /** NACE codes, MYK mandatory lists, static legal/reference datasets */
  reference: 30 * 60 * 1000,
} as const;

export const QUERY_GC_TIMES = {
  default: 20 * 60 * 1000,
  reference: 60 * 60 * 1000,
} as const;

/**
 * Tenant-isolated query key builders so cross-organization or cross-user cache
 * collisions cannot occur.
 */
export const queryKeys = {
  tenantScope: (orgId: string | null | undefined, userId: string | null | undefined) =>
    ["tenant", orgId ?? "personal", userId ?? "anon"] as const,
  companies: (orgId: string | null | undefined, userId: string | null | undefined, page = 1, search = "") =>
    ["tenant", orgId ?? "personal", userId ?? "anon", "companies", { page, search }] as const,
  employees: (orgId: string | null | undefined, companyId: string | null | undefined, page = 1, search = "") =>
    ["tenant", orgId ?? "personal", "employees", companyId ?? "all", { page, search }] as const,
  dashboard: (orgId: string | null | undefined, userId: string | null | undefined) =>
    ["tenant", orgId ?? "personal", userId ?? "anon", "dashboard"] as const,
  billingOverview: (userId: string | null | undefined) =>
    ["billing", "overview", userId ?? "anon"] as const,
  billingCatalog: () => ["reference", "billing-catalog"] as const,
  naceCatalog: () => ["reference", "nace-catalog"] as const,
  mykCatalog: () => ["reference", "myk-catalog"] as const,
  riskLibrary: () => ["reference", "risk-library"] as const,
} as const;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: QUERY_STALE_TIMES.operationalMedium,
      gcTime: QUERY_GC_TIMES.default,
      retry: (failureCount, error) => {
        const status = Number((error as { status?: number })?.status);
        const message = String((error as { message?: string })?.message || "").toLowerCase();
        const retryable =
          [408, 429, 502, 503, 504].includes(status) ||
          message.includes("network") ||
          message.includes("failed to fetch");
        return retryable && failureCount < 2;
      },
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 8000),
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
    },
    mutations: {
      retry: 0,
    },
  },
});

const registeredCacheClearers = new Set<() => void>();

/**
 * Allows lazily loaded modules (billing, OSGB, notifications) to register their
 * cache clearers without pulling those modules into the initial entry bundle.
 */
export function registerCacheClearer(clearer: () => void) {
  registeredCacheClearers.add(clearer);
  return () => {
    registeredCacheClearers.delete(clearer);
  };
}

/**
 * Clears all client-side query, billing, OSGB, notification, and session page caches
 * on sign-out or user/organization switch to guarantee tenant isolation.
 */
export function clearAllClientCaches() {
  queryClient.clear();
  clearPageSessionCache();
  for (const clearer of registeredCacheClearers) {
    try {
      clearer();
    } catch {
      // ignore individual clearer errors during sign-out cleanup
    }
  }
}
