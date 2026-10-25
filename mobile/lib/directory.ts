import type { BillingOverview } from "@/types/domain";
import type { PageResult } from "@/types/directory";

export const COMPANY_FEATURE_KEY = "companies.count";
export const EMPLOYEE_FEATURE_KEY = "employees.count";

export function canReadFeature(overview: BillingOverview | null, featureKey: string) {
  const entitlement = overview?.entitlements.find((item) => item.featureKey === featureKey);
  return entitlement?.isEnabled === true;
}

export function displayDate(value: string | null | undefined, includeTime = false) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return includeTime ? date.toLocaleString("tr-TR") : date.toLocaleDateString("tr-TR");
}

export function personName(first: string | null, last: string | null, full: string | null) {
  return full?.trim() || [first, last].filter(Boolean).join(" ").trim() || "İsimsiz çalışan";
}

export function mergeDirectoryPages<T extends { id: string }>(pages: Array<PageResult<T>> | undefined) {
  const seen = new Set<string>();
  return (pages ?? []).flatMap((page) => page.items).filter((item) => !seen.has(item.id) && Boolean(seen.add(item.id)));
}
