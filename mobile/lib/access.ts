import type { BillingOverview } from "@/types/domain";

export function canUseFeature(overview: BillingOverview | null, featureKey: string) {
  const entitlement = overview?.entitlements.find((item) => item.featureKey === featureKey);
  return entitlement?.allowed === true && entitlement.isEnabled === true;
}
