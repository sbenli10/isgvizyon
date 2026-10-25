export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  role: string | null;
  is_active: boolean | null;
  organization_id: string | null;
  active_workspace_id: string | null;
  subscription_plan: string | null;
  subscription_status: string | null;
  subscription_started_at: string | null;
  subscription_expires_at: string | null;
  trial_ends_at: string | null;
};

export type Workspace = {
  workspace_id: string | null;
  workspace_name: string;
  workspace_type: "personal" | "owned_organization" | "joined_organization";
  role: string;
  is_active: boolean;
  is_current: boolean;
};

export type Entitlement = {
  featureKey: string;
  isEnabled: boolean;
  limitValue: number | null;
  period: "monthly" | "lifetime" | null;
  currentUsage: number;
  currentValue: number;
  allowed: boolean;
};

export type BillingOverview = {
  organizationId: string;
  isOrganizationAdmin: boolean;
  planCode: string;
  planName: string;
  status: string;
  entitlements: Entitlement[];
  daysLeftInTrial: number;
  currentPeriodEnd: string | null;
};

export type Notification = {
  id: string; user_id: string; type: string; category: string; title: string;
  message: string; action_url: string | null; action_label: string | null;
  is_read: boolean; read_at: string | null; priority: string | null;
  created_at: string | null; expires_at: string | null;
};
