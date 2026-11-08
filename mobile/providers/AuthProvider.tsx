import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase, startAuthRefreshLifecycle } from "@/lib/supabase";
import { activeOrganizationStorage } from "@/lib/secureStorage";
import { clearOrganizationCache, queryClient } from "@/lib/query";
import { devLog, loginErrorMessage, toAppError } from "@/lib/errors";
import { getBillingOverview, getProfile, getVerifiedUser, listWorkspaces, switchWorkspace as switchWorkspaceRpc } from "@/services/mobileData";
import type { BillingOverview, Profile, Workspace } from "@/types/domain";
import { resolveProtectedDestination } from "@/lib/routeGuard";
import { chooseStartupWorkspace } from "@/lib/workspaces";

export type AuthPhase = "initializing" | "unauthenticated" | "profile_loading" | "profile_missing" | "pending" | "suspended" | "active" | "organization_required" | "ready" | "error";
type State = { phase: AuthPhase; session: Session | null; user: User | null; profile: Profile | null; workspaces: Workspace[]; activeWorkspace: Workspace | null; billing: BillingOverview | null; error: string | null; syncedAt: Date | null };
const initial: State = { phase: "initializing", session: null, user: null, profile: null, workspaces: [], activeWorkspace: null, billing: null, error: null, syncedAt: null };
type ContextValue = State & { refresh: () => Promise<void>; selectWorkspace: (id: string) => Promise<void>; signIn: (email: string, password: string) => Promise<void>; signOut: () => Promise<void> };
const Context = createContext<ContextValue | null>(null);

export { resolveProtectedDestination };

export function AuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<State>(initial);
  const bootId = useRef(0);

  const hydrate = useCallback(async (session: Session | null) => {
    const run = ++bootId.current;
    if (!session) { setState({ ...initial, phase: "unauthenticated" }); return; }
    setState((value) => ({ ...value, phase: "profile_loading", session, user: session.user, error: null }));
    try {
      const verified = await getVerifiedUser();
      if (run !== bootId.current) return;
      if (!verified || verified.id !== session.user.id) { await supabase.auth.signOut(); setState({ ...initial, phase: "unauthenticated" }); return; }
      const profile = await getProfile(verified.id);
      if (!profile) { setState({ ...initial, phase: "profile_missing", session, user: verified }); return; }
      if (profile.is_active === false) { setState({ ...initial, phase: "suspended", session, user: verified, profile }); return; }
      setState((value) => ({ ...value, phase: "active", profile, user: verified }));
      const [workspaces, storedId] = await Promise.all([listWorkspaces(), activeOrganizationStorage.get()]);
      const choice = chooseStartupWorkspace(workspaces, storedId);
      if (!choice.selected) {
        await activeOrganizationStorage.clear();
        setState({ ...initial, phase: "organization_required", session, user: verified, profile, workspaces: choice.organizations, syncedAt: new Date() });
        return;
      }
      if (!choice.selected.is_current) await switchWorkspaceRpc(choice.selected.workspace_id!);
      await activeOrganizationStorage.set(choice.selected.workspace_id!);
      const [freshProfile, billing] = await Promise.all([getProfile(verified.id), getBillingOverview()]);
      if (run !== bootId.current) return;
      setState({ phase: "ready", session, user: verified, profile: freshProfile ?? profile, workspaces: choice.organizations, activeWorkspace: choice.selected, billing, error: null, syncedAt: new Date() });
    } catch (error) {
      devLog("auth hydrate", error);
      const appError = toAppError(error);
      setState((value) => ({ ...value, phase: appError.code === "session" ? "unauthenticated" : "error", error: appError.message }));
    }
  }, []);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw toAppError(error, "Oturum yüklenemedi.");
    await hydrate(data.session);
  }, [hydrate]);

  useEffect(() => {
    const stopRefresh = startAuthRefreshLifecycle();
    void refresh();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => { void hydrate(session); }, 0);
    });
    return () => { bootId.current += 1; subscription.unsubscribe(); stopRefresh(); };
  }, [hydrate, refresh]);

  const selectWorkspace = useCallback(async (id: string) => {
    const oldId = state.activeWorkspace?.workspace_id ?? null;
    if (!state.user) return;
    await clearOrganizationCache(state.user.id, oldId);
    await switchWorkspaceRpc(id);
    await activeOrganizationStorage.set(id);
    await refresh();
  }, [refresh, state.activeWorkspace?.workspace_id, state.user]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(loginErrorMessage(error));
  }, []);

  const signOut = useCallback(async () => {
    bootId.current += 1;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw toAppError(error, "Oturum kapatılamadı. Lütfen tekrar deneyin.");
    queryClient.clear();
    await activeOrganizationStorage.clear();
    setState({ ...initial, phase: "unauthenticated" });
  }, []);

  const value = useMemo(() => ({ ...state, refresh, selectWorkspace, signIn, signOut }), [refresh, selectWorkspace, signIn, signOut, state]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAuth() { const value = useContext(Context); if (!value) throw new Error("AuthProvider eksik"); return value; }
