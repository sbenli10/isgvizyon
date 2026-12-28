import type { ManualPaymentStatus } from "@/lib/billing";

export type JobStatus = "pending" | "approved" | "rejected" | "archived";

export type AdminView =
  | "overview"
  | "users"
  | "activity"
  | "modules"
  | "pricing"
  | "payments"
  | "security"
  | "system"
  | "audit"
  | "moderation"
  | "announcements";

export type JobPost = {
  id: string;
  title: string;
  content: string;
  city: string | null;
  source_name: string | null;
  source_type: string;
  contact_phone: string | null;
  contact_email: string | null;
  status: JobStatus;
  created_at: string | null;
  published_at: string | null;
};

export type JobComment = {
  id: string;
  job_post_id: string;
  author_name: string | null;
  comment: string;
  status: "pending" | "approved" | "rejected";
  created_at: string | null;
};

export type TrendPoint = {
  label: string;
  day?: string;
  value: number;
};

export type PlatformUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string | null;
  subscription_plan: string | null;
  subscription_status: string | null;
  is_active: boolean | null;
  is_platform_admin: boolean | null;
  created_at: string | null;
  last_login_at: string | null;
};

export type ModuleMetric = {
  label: string;
  total: number;
  today: number;
};

export type UserActivity = {
  id: string;
  module: string;
  action: string;
  detail: string | null;
  created_at: string | null;
};

export type PlatformOverview = {
  generated_at?: string;
  users: {
    total: number;
    today_signups: number;
    today_logins: number;
    active: number;
    platform_admins: number;
  };
  jobs: {
    pending_posts: number;
    approved_posts: number;
    pending_comments: number;
  };
  modules: Record<string, ModuleMetric>;
  daily_signups: TrendPoint[];
  daily_logins: TrendPoint[];
  latest_users: PlatformUser[];
  alerts: Array<{ label: string; value: number }>;
};

export type PlatformPlanPrice = {
  plan_code: string;
  code: string | null;
  plan_name: string | null;
  name: string | null;
  description: string | null;
  price: number | null;
  currency: string | null;
  billing_period: string | null;
  is_active: boolean | null;
  updated_at: string | null;
};

export type PlanPriceFormState = Record<
  string,
  {
    price: string;
    currency: string;
    billing_period: string;
    is_active: boolean;
    description: string;
  }
>;

export type DemoSettingsForm = {
  duration_days: string;
  title: string;
  description: string;
};

export type PlatformPlanComparisonFormRow = {
  id?: string | null;
  feature_key: string;
  feature_label: string;
  free_value: string;
  premium_value: string;
  osgb_value: string;
  sort_order: number;
  is_active: boolean;
};

export type PlatformPlanFeatureRow = {
  plan_code: string;
  feature_key: string;
  limit_value: string;
  is_enabled: boolean;
  period: "monthly" | "lifetime" | "";
};

export type PlatformAdminSecuritySettings = {
  guard_enabled: boolean;
  guard_configured: boolean;
  session_ttl_minutes: string;
  maintenance_mode: boolean;
  registration_enabled: boolean;
  job_moderation_required: boolean;
  readonly_mode: boolean;
  support_email: string;
  platform_notice: string;
  notice_enabled: boolean;
};

export type PlatformAdminAuditLog = {
  id: string;
  admin_email: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string | null;
};

export type PaymentFilter = ManualPaymentStatus | "all";

export type BankSettingsForm = {
  accountHolder: string;
  iban: string;
  bankName: string;
  instructions: string;
};

export const emptyOverview: PlatformOverview = {
  users: { total: 0, today_signups: 0, today_logins: 0, active: 0, platform_admins: 0 },
  jobs: { pending_posts: 0, approved_posts: 0, pending_comments: 0 },
  modules: {},
  daily_signups: [],
  daily_logins: [],
  latest_users: [],
  alerts: [],
};

export const defaultSecuritySettings: PlatformAdminSecuritySettings = {
  guard_enabled: false,
  guard_configured: false,
  session_ttl_minutes: "45",
  maintenance_mode: false,
  registration_enabled: true,
  job_moderation_required: true,
  readonly_mode: false,
  support_email: "",
  platform_notice: "",
  notice_enabled: false,
};

export const defaultBankSettings: BankSettingsForm = {
  accountHolder: "",
  iban: "",
  bankName: "",
  instructions: "Ödeme onayı 1 iş günü içinde yapılır.",
};
