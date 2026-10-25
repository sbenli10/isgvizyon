import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { AppError, toAppError } from "@/lib/errors";
import type { BillingOverview, Notification, Profile, Workspace } from "@/types/domain";
import { organizationalWorkspaces } from "@/lib/workspaces";

const profileColumns = "id, full_name, email, phone, role, is_active, organization_id, active_workspace_id, subscription_plan, subscription_status, subscription_started_at, subscription_expires_at, trial_ends_at";

export async function getVerifiedUser(): Promise<User | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw toAppError(error, "Oturum doğrulanamadı.");
  return data.user;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from("profiles").select(profileColumns).eq("id", userId).maybeSingle();
  if (error) throw toAppError(error, "Profil yüklenemedi.");
  return data as Profile | null;
}

export async function listWorkspaces(): Promise<Workspace[]> {
  const { data, error } = await supabase.rpc("list_my_workspaces");
  if (error) throw toAppError(error, "Organizasyon üyelikleri yüklenemedi.");
  return ((data ?? []) as Workspace[]).filter((item) => item.is_active);
}

export async function switchWorkspace(workspaceId: string) {
  const eligible = organizationalWorkspaces(await listWorkspaces());
  if (!eligible.some((item) => item.workspace_id === workspaceId))
    throw new AppError("membership", "Organizasyon üyeliği bulunamadı.", 403);
  const { data, error } = await supabase.rpc("switch_workspace", { p_organization_id: workspaceId });
  if (error) throw toAppError(error, "Organizasyon değiştirilemedi.");
  if (data !== workspaceId) throw new AppError("membership", "Organizasyon üyeliği doğrulanamadı.", 403);
  return workspaceId;
}

export async function getBillingOverview(): Promise<BillingOverview> {
  const { data, error } = await supabase.rpc("get_my_billing_overview");
  if (error) throw toAppError(error, "Plan bilgileri yüklenemedi.");
  if (!data || typeof data !== "object") throw new AppError("data", "Plan bilgileri yüklenemedi.");
  return data as unknown as BillingOverview;
}

const notificationColumns = "id, user_id, type, category, title, message, action_url, action_label, is_read, read_at, priority, created_at, expires_at";

export async function getNotifications(userId: string, limit = 50): Promise<Notification[]> {
  const { data, error } = await supabase.from("notifications").select(notificationColumns)
    .eq("user_id", userId).or("expires_at.is.null,expires_at.gt.now()")
    .order("created_at", { ascending: false }).limit(Math.min(limit, 50));
  if (error) throw toAppError(error, "Bildirimler yüklenemedi.");
  return (data ?? []) as Notification[];
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const readAt = new Date().toISOString();
  const { data, error } = await supabase.from("notifications").update({ is_read: true, read_at: readAt })
    .eq("id", notificationId).eq("user_id", userId).select(notificationColumns).single();
  if (error) throw toAppError(error, "Bildirim güncellenemedi.");
  return data as Notification;
}
