//src\contexts\AuthContext.tsx
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Sentry } from "@/lib/sentry";
import { clearUserDrafts } from "@/hooks/usePersistentDraft";
import { clearPlatformAdminSession } from "@/lib/platformAdminSession";
import { clearAllClientCaches } from "@/lib/queryClient";

type AuthProfile = Database["public"]["Tables"]["profiles"]["Row"];

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: AuthProfile | null;
  refreshProfile: () => Promise<void>;
  loading: boolean;
  authInitialized: boolean;
  profileInitialized: boolean;
  profileLoading: boolean;
  isAuthLoading: boolean;
  isAuthenticated: boolean;
  authStatus: "initializing" | "authenticated" | "unauthenticated";
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  refreshProfile: async () => {},
  loading: true,
  authInitialized: false,
  profileInitialized: false,
  profileLoading: false,
  isAuthLoading: true,
  isAuthenticated: false,
  authStatus: "initializing",
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [profileInitialized, setProfileInitialized] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const signOutInProgressRef = useRef(false);
  const profileRef = useRef<AuthProfile | null>(null);
  const profileRequestRef = useRef<Promise<AuthProfile | null> | null>(null);
  const profileRequestUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    console.log("AuthProvider MOUNTED");
    return () => {
      console.log("AuthProvider UNMOUNTED");
    };
  }, []);

  const fetchProfile = useCallback(async (userId: string | null) => {
    if (!userId) {
      profileRef.current = null;
      setProfile(null);
      setProfileInitialized(true);
      setProfileLoading(false);
      return null;
    }

    if (profileRequestRef.current && profileRequestUserIdRef.current === userId) {
      return profileRequestRef.current;
    }

    setProfileInitialized(false);
    setProfileLoading(true);

    const request = (async () => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", userId)
          .maybeSingle();

        if (error) {
          console.error("Failed to get profile:", error);
          profileRef.current = null;
          setProfile(null);
          return null;
        }

        profileRef.current = data ?? null;
        setProfile(data ?? null);
        return data ?? null;
      } finally {
        setProfileInitialized(true);
        setProfileLoading(false);
        if (profileRequestUserIdRef.current === userId) {
          profileRequestRef.current = null;
          profileRequestUserIdRef.current = null;
        }
      }
    })();

    profileRequestRef.current = request;
    profileRequestUserIdRef.current = userId;
    return request;
  }, []);

  useEffect(() => {
    let mounted = true;
    let initialSessionResolved = false;

    const hasAuthParams =
      window.location.search.includes("code=") ||
      window.location.search.includes("access_token=") ||
      window.location.hash.includes("access_token=") ||
      window.location.pathname === "/auth/callback";

    const applySession = async (nextSession: Session | null, finishLoading = false) => {
      if (!mounted) return;

      console.log("AuthProvider applySession", {
        hasSession: Boolean(nextSession),
        userId: nextSession?.user?.id ?? null,
        finishLoading,
      });

      // 1. Gereksiz render'ı önlerken yenilenen access_token'ı state'e yansıt
      setSession((prevSession) => {
        if (
          prevSession?.user?.id === nextSession?.user?.id &&
          prevSession?.access_token === nextSession?.access_token &&
          prevSession?.expires_at === nextSession?.expires_at
        ) {
          return prevSession;
        }
        return nextSession;
      });

      // 2. Sentry Kullanıcı Güncellemesi (KVKK veri minimizasyonu: yalnızca anonimleştirilmiş user id)
      Sentry.setUser(
        nextSession?.user
          ? {
              id: nextSession.user.id,
            }
          : null,
      );

      const prevUserId = profileRef.current?.id ?? null;
      const nextUserId = nextSession?.user?.id ?? null;
      if (prevUserId && prevUserId !== nextUserId) {
        clearAllClientCaches();
      }

      if (nextSession?.user?.id && profileRef.current?.id === nextSession.user.id) {
        setProfileInitialized(true);
        setProfileLoading(false);
      } else if (nextSession?.user?.id) {
        await fetchProfile(nextSession.user.id);
      } else {
        profileRef.current = null;
        setProfile(null);
        setProfileInitialized(true);
        setProfileLoading(false);
      }

      if (mounted && finishLoading) {
        setAuthInitialized(true);
        setLoading(false);
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      console.log("AuthProvider onAuthStateChange", {
        event,
        hasSession: Boolean(nextSession),
        userId: nextSession?.user?.id ?? null,
        initialSessionResolved,
      });

      if (event === "SIGNED_OUT" && !signOutInProgressRef.current) {
        void (async () => {
          for (let attempt = 0; attempt < 3; attempt += 1) {
            const { data } = await supabase.auth.getSession();
            if (data.session) {
              console.log("AuthProvider SIGNED_OUT recovered existing session", {
                userId: data.session.user?.id ?? null,
                attempt,
              });
              await applySession(data.session, true);
              return;
            }
            await wait(250 * (attempt + 1));
          }

          await applySession(null, true);
        })();
        return;
      }

      void applySession(nextSession, initialSessionResolved);
    });

    const initializeSession = async () => {
      setLoading(true);
      console.log("AuthProvider initializeSession:start", {
        hasAuthParams,
      });

      try {
        if (hasAuthParams) {
          for (let attempt = 0; attempt < 12; attempt += 1) {
            const { data, error } = await supabase.auth.getSession();

            if (error) {
              console.error("Auth initialization failed:", error);
              break;
            }

            if (data.session) {
              if (!mounted) return;

              initialSessionResolved = true;
              console.log("AuthProvider initializeSession:resolved-from-auth-params", {
                userId: data.session.user?.id ?? null,
              });

              await applySession(data.session, true);

              return;
            }

            await wait(250);
          }
        }

        const { data, error } = await supabase.auth.getSession();

        if (!mounted) return;

        if (error) {
          console.error("Failed to get session:", error);
        }

        initialSessionResolved = true;
        console.log("AuthProvider initializeSession:resolved", {
          hasSession: Boolean(data.session),
          userId: data.session?.user?.id ?? null,
        });

        await applySession(data.session, true);
      } catch (error) {
        console.error("Auth initialization crashed:", error);
        initialSessionResolved = true;
        await applySession(null, true);
      }
    };

    void initializeSession();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signOut = useCallback(async () => {
    const activeUserId = session?.user?.id ?? null;
    let signOutError: unknown = null;

    try {
      signOutInProgressRef.current = true;
      clearPlatformAdminSession();
      clearAllClientCaches();
      profileRef.current = null;
      setSession(null);
      setProfile(null);
      setProfileInitialized(true);
      setProfileLoading(false);
      setAuthInitialized(true);
      setLoading(false);
      Sentry.setUser(null);
      await supabase.auth.signOut();
    } catch (error) {
      signOutError = error;
    } finally {
      try {
        localStorage.removeItem("denetron_extension_auth");
        sessionStorage.removeItem("denetron_extension_auth");
      } catch (error) {
        console.warn("Extension auth fallback temizlenemedi:", error);
      }

      if (activeUserId) {
        try {
          clearUserDrafts(activeUserId);
        } catch (error) {
          console.warn("Kullanıcı draftları temizlenemedi:", error);
        }
      }

      signOutInProgressRef.current = false;
    }

    if (signOutError) {
      throw signOutError;
    }
  }, [session?.user?.id]);

  const refreshProfile = useCallback(async () => {
    await fetchProfile(session?.user?.id ?? null);
  }, [fetchProfile, session?.user?.id]);

  const isAuthLoading = loading || !authInitialized || (Boolean(session) && !profileInitialized);
  const isAuthenticated = authInitialized && Boolean(session);
  const authStatus: AuthContextType["authStatus"] = !authInitialized
    ? "initializing"
    : session
      ? "authenticated"
      : "unauthenticated";

  const contextValue = useMemo<AuthContextType>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      refreshProfile,
      loading: isAuthLoading,
      authInitialized,
      profileInitialized,
      profileLoading,
      isAuthLoading,
      isAuthenticated,
      authStatus,
      signOut,
    }),
    [
      session,
      profile,
      refreshProfile,
      isAuthLoading,
      authInitialized,
      profileInitialized,
      profileLoading,
      isAuthenticated,
      authStatus,
      signOut,
    ],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}
