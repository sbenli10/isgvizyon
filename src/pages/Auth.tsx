import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle,
  ClipboardCheck,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Shield,
  Sparkles,
  User,
} from "lucide-react";
import { Wordmark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { fetchDashboardSnapshot, writeDashboardSnapshot } from "@/lib/dashboardCache";
import { resolvePostAuthRoute } from "@/lib/navigationPersistence";
import { startNamedFlow } from "@/lib/perfTiming";
import { clearPlatformAdminSession, markPlatformAdminSession } from "@/lib/platformAdminSession";
import { getUserFacingError, getUserFacingErrorDescription } from "@/lib/userFacingError";
import { isDeviceTrusted, trustCurrentDevice } from "@/utils/deviceFingerprint";
import { toast } from "sonner";

type AuthMode = "login" | "register" | "wait" | "mfa";
type NoticeType = "info" | "success" | "warning" | "error";

const OAUTH_INTENT_STORAGE_KEY = "denetron-oauth-intent";
const APP_URL_FALLBACK = "https://www.isgvizyon.com";

interface FormData {
  email: string;
  password: string;
  passwordConfirm: string;
  fullName: string;
  consentDataProcessing: boolean;
  consentMarketing: boolean;
}

type FieldErrors = Partial<Record<keyof FormData | "mfaCode" | "forgotEmail", string>>;

type LoginTarget = "app" | "platform-admin";

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function getAppOrigin() {
  const configuredUrl = (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.trim();
  if (configuredUrl) return configuredUrl.replace(/\/+$/, "");

  if (typeof window !== "undefined" && window.location.origin) {
    const { origin, hostname } = window.location;
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") return origin;
  }

  return APP_URL_FALLBACK;
}

function validateEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function validatePassword(password: string) {
  return password.length >= 8;
}

function Notice({ type, title, description }: { type: NoticeType; title: string; description?: string }) {
  const styles = useMemo(() => {
    switch (type) {
      case "success":
        return {
          wrap: "border-border bg-[hsl(var(--success-soft))]",
          icon: <CheckCircle2 className="h-4 w-4 text-[hsl(var(--success))]" />,
        };
      case "warning":
        return {
          wrap: "border-border bg-[hsl(var(--warning-soft))]",
          icon: <AlertTriangle className="h-4 w-4 text-[hsl(var(--warning))]" />,
        };
      case "error":
        return {
          wrap: "border-border bg-[hsl(var(--danger-soft))]",
          icon: <AlertTriangle className="h-4 w-4 text-destructive" />,
        };
      case "info":
      default:
        return {
          wrap: "border-border bg-secondary",
          icon: <Info className="h-4 w-4 text-primary" />,
        };
    }
  }, [type]);

  return (
    <div data-auth-notice={type} className={cn("rounded-xl border p-4", styles.wrap)}>
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">{styles.icon}</div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-foreground">{title}</div>
          {description ? <div className="mt-1 text-xs leading-5 text-muted-foreground">{description}</div> : null}
        </div>
      </div>
    </div>
  );
}

type StrengthLevel = "zayıf" | "orta" | "iyi" | "çok iyi";

function scorePassword(pw: string): { score: number; level: StrengthLevel } {
  if (!pw) return { score: 0, level: "zayıf" };

  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (/password|123456|qwerty|111111|000000/i.test(pw)) score = Math.max(0, score - 2);

  const clamped = Math.min(5, Math.max(0, score));
  const level: StrengthLevel = clamped <= 1 ? "zayıf" : clamped === 2 ? "orta" : clamped === 3 ? "iyi" : "çok iyi";

  return { score: clamped, level };
}

function StrengthBar({ password }: { password: string }) {
  const { score, level } = useMemo(() => scorePassword(password), [password]);
  const pct = (score / 5) * 100;
  const color =
    level === "zayıf"
      ? "from-rose-500 to-orange-500"
      : level === "orta"
        ? "from-amber-500 to-yellow-500"
        : level === "iyi"
          ? "from-emerald-500 to-cyan-500"
          : "from-cyan-500 to-indigo-500";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">Şifre Gücü</span>
        <span
          className={cn(
            "text-[11px] font-bold tracking-wide",
            level === "zayıf"
              ? "text-destructive"
              : level === "orta"
                ? "text-[hsl(var(--warning))]"
                : level === "iyi"
                  ? "text-[hsl(var(--success))]"
                  : "text-primary",
          )}
        >
          {level.toUpperCase()}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full border border-border bg-secondary">
        <div className={cn("h-full rounded-full bg-gradient-to-r transition-[width] duration-300", color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function AnimatedPanel({ activeKey, children }: { activeKey: string; children: React.ReactNode }) {
  return (
    <div key={activeKey} className="animate-[authIn_220ms_ease-out]">
      {children}
      <style>{`
        @keyframes authIn {
          from { opacity: 0; transform: translateY(10px) scale(0.995); filter: blur(10px); }
          to   { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
        }
      `}</style>
    </div>
  );
}

function FancyInput({ icon, error, children }: { icon: React.ReactNode; error?: string; children: React.ReactNode }) {
  return (
    <div className="group">
      <div
        data-auth-input-shell="true"
        className={cn(
          "relative rounded-lg border bg-card transition",
          error ? "border-destructive" : "border-border focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30",
        )}
      >
        <div className="relative rounded-lg bg-card" data-auth-input-inner="true">
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground transition group-focus-within:text-primary">{icon}</div>
          <div className="pl-10">{children}</div>
        </div>
      </div>
      {error ? <p className="mt-2 text-xs font-medium text-destructive">{error}</p> : null}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.68-.06-1.34-.18-1.97H12v3.73h5.39a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.9-1.75 2.98-4.34 2.98-7.28Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.61-2.44l-3.23-2.5c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.08v2.58A9.98 9.98 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.41 13.9A5.98 5.98 0 0 1 6.1 12c0-.66.11-1.3.31-1.9V7.52H3.08A9.98 9.98 0 0 0 2 12c0 1.61.39 3.13 1.08 4.48l3.33-2.58Z" />
      <path fill="#EA4335" d="M12 5.98c1.47 0 2.8.5 3.84 1.5l2.88-2.88C16.95 2.98 14.69 2 12 2 8.09 2 4.73 4.24 3.08 7.52l3.33 2.58C7.2 7.74 9.4 5.98 12 5.98Z" />
    </svg>
  );
}

export default function Auth() {
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<AuthMode>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [verifyEmail, setVerifyEmail] = useState("");
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [showKvkkModal, setShowKvkkModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [mfaCode, setMfaCode] = useState("");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [trustDevice, setTrustDevice] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: NoticeType; title: string; description?: string } | null>({
    type: "info",
    title: "Güvenli giriş",
    description: "Hesabınıza güvenli şekilde erişin. Şüpheli cihazlarda ek doğrulama otomatik devreye girer.",
  });
  const [formData, setFormData] = useState<FormData>({
    email: "",
    password: "",
    passwordConfirm: "",
    fullName: "",
    consentDataProcessing: false,
    consentMarketing: false,
  });

  const isExtension = useMemo(() => new URLSearchParams(window.location.search).get("ext") === "true", []);
  const isAdminEntry = ["/admin-login", "/admin/login", "/admin"].includes(location.pathname) || new URLSearchParams(location.search).get("admin") === "true";
  const loginTarget: LoginTarget = isAdminEntry ? "platform-admin" : "app";
  const callbackUrl = useMemo(() => (isExtension ? "/auth/callback?ext=true" : "/auth/callback"), [isExtension]);
  const appOrigin = useMemo(() => getAppOrigin(), []);
  const authCallbackRedirect = useMemo(() => `${appOrigin}${isExtension ? "/auth/callback?ext=true" : "/auth/callback"}`, [appOrigin, isExtension]);
  const isBusy = loading || googleLoading;

  const verifyPlatformAdminAccess = async (userId: string) => {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, role, is_active, is_platform_admin")
      .eq("id", userId)
      .maybeSingle();

    if (error) throw error;

    const isAdmin = data?.is_platform_admin === true;

    return Boolean(isAdmin && data?.is_active !== false);
  };

  const completeSuccessfulLogin = async (userId: string) => {
    await supabase.from("profiles").update({ last_login_at: new Date().toISOString() }).eq("id", userId);
    await prefetchInitialData(userId);

    if (loginTarget === "platform-admin") {
      const allowed = await verifyPlatformAdminAccess(userId);

      if (!allowed) {
        clearPlatformAdminSession();
        await supabase.auth.signOut();
        throw new Error("Bu hesap platform yönetim paneline giriş yetkisine sahip değil.");
      }

      markPlatformAdminSession();
      toast.success("Platform sahibi girişi başarılı!");
      setNotice({ type: "success", title: "Platform girişi başarılı", description: "Yönetim paneline yönlendiriliyorsunuz..." });
      navigate("/platform-admin", { replace: true });
      return;
    }

    clearPlatformAdminSession();
    toast.success("Giriş başarılı!");
    setNotice({ type: "success", title: "Giriş başarılı", description: "Yönlendiriliyorsunuz..." });
    navigate(callbackUrl);
  };

  useEffect(() => {
    const reason = new URLSearchParams(location.search).get("reason");
    if (reason === "session_expired") {
      setNotice({
        type: "warning",
        title: "Oturumunuz sona erdi",
        description: "Güvenliğiniz için yeniden giriş yapmanız gerekiyor. Kaldığınız sayfaya girişten sonra dönebilirsiniz.",
      });
    }
  }, [location.search]);

  useEffect(() => {
    const previousBodyBackground = document.body.style.background;
    const previousHtmlBackground = document.documentElement.style.background;
    const appRoot = document.getElementById("root");
    const previousRootBackground = appRoot?.style.background;

    document.body.style.background = "#eaf0f8";
    document.documentElement.style.background = "#eaf0f8";
    if (appRoot) appRoot.style.background = "#eaf0f8";

    return () => {
      document.body.style.background = previousBodyBackground;
      document.documentElement.style.background = previousHtmlBackground;
      if (appRoot && previousRootBackground !== undefined) appRoot.style.background = previousRootBackground;
    };
  }, []);

  const setFieldError = (field: keyof FieldErrors, message?: string) => {
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (!message) delete next[field];
      else next[field] = message;
      return next;
    });
  };

  const clearAllErrors = () => setFieldErrors({});

  useEffect(() => {
    const checkUser = async () => {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.user) {
        if (loginTarget === "platform-admin") {
          const allowed = await verifyPlatformAdminAccess(data.session.user.id);

          if (allowed) {
            markPlatformAdminSession();
            navigate("/platform-admin", { replace: true });
            return;
          }

          clearPlatformAdminSession();
          await supabase.auth.signOut();
          setNotice({
            type: "error",
            title: "Platform yetkisi yok",
            description: "Bu hesap platform yönetim paneline giriş yetkisine sahip değil.",
          });
          return;
        }

        if (isExtension) {
          navigate(callbackUrl, { replace: true });
          return;
        }

        const targetRoute = resolvePostAuthRoute(callbackUrl);
        navigate(targetRoute, { replace: true });
      }
    };
    void checkUser();
  }, [navigate, callbackUrl, loginTarget, isExtension]);

  useEffect(() => {
    if (!isAdminEntry) return;
    setMode("login");
    setNotice({
      type: "info",
      title: "Platform sahibi girişi",
      description: "Bu ekran yalnızca yayın, ilan ve platform yönetimi yetkisi olan hesaplar içindir.",
    });
  }, [isAdminEntry]);

  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes("type=signup")) {
      setNotice({ type: "info", title: "E-posta doğrulanıyor", description: "Kısa bir süre içinde girişe döneceksiniz." });
      toast.info("E-posta doğrulanıyor...");
      setTimeout(() => {
        toast.success("E-posta doğrulandı! Giriş yapabilirsiniz.");
        setMode("login");
        setNotice({ type: "success", title: "E-posta doğrulandı", description: "Şimdi giriş yapabilirsiniz." });
        window.location.hash = "";
      }, 1500);
    }
  }, []);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setTimeout(() => setResendCountdown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setFieldError(name as keyof FormData, undefined);
  };

  const prefetchInitialData = async (userId: string) => {
    try {
      const snapshot = await fetchDashboardSnapshot(userId);
      writeDashboardSnapshot(userId, snapshot);
    } catch (error) {
      console.warn("Initial dashboard prefetch skipped:", error);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setNotice({ type: "info", title: "Google ile giriş", description: "Google hesabınıza yönlendiriliyorsunuz..." });

    try {
      window.localStorage.setItem(
        OAUTH_INTENT_STORAGE_KEY,
        JSON.stringify({ accountType: "individual", email: formData.email.trim() || null }),
      );

      const redirectTo = `${window.location.origin}${callbackUrl}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo, queryParams: { access_type: "offline", prompt: "select_account" } },
      });
      if (error) throw error;
    } catch (error: unknown) {
      const details = getUserFacingError(error);
      toast.error(details.title, { description: getUserFacingErrorDescription(error) });
      setNotice({ type: details.severity, title: details.title, description: getUserFacingErrorDescription(error) });
      setGoogleLoading(false);
    }
  };

  const validateLoginForm = () => {
    clearAllErrors();
    let ok = true;
    const email = formData.email.trim();

    if (!email) {
      setFieldError("email", "E-posta gerekli.");
      ok = false;
    } else if (!validateEmail(email)) {
      setFieldError("email", "Geçerli bir e-posta adresi girin.");
      ok = false;
    }

    if (!formData.password) {
      setFieldError("password", "Şifre gerekli.");
      ok = false;
    }

    if (!ok) setNotice({ type: "error", title: "Lütfen alanları kontrol edin", description: "Eksik veya hatalı bilgi var." });
    return ok;
  };

  const validateRegisterForm = () => {
    clearAllErrors();
    let ok = true;
    const email = formData.email.trim();

    if (!formData.fullName.trim()) {
      setFieldError("fullName", "Ad-soyad gerekli.");
      ok = false;
    }
    if (!email) {
      setFieldError("email", "E-posta gerekli.");
      ok = false;
    } else if (!validateEmail(email)) {
      setFieldError("email", "Geçerli bir e-posta adresi girin.");
      ok = false;
    }
    if (!validatePassword(formData.password)) {
      setFieldError("password", "Şifre en az 8 karakter olmalı.");
      ok = false;
    }
    if (formData.password !== formData.passwordConfirm) {
      setFieldError("passwordConfirm", "Şifreler eşleşmiyor.");
      ok = false;
    }
    if (!formData.consentDataProcessing) {
      setFieldError("consentDataProcessing", "Kayıt olmak için Aydınlatma Metni ve Kullanıcı Sözleşmesini onaylamanız gerekmektedir.");
      ok = false;
    }

    if (!ok) setNotice({ type: "error", title: "Lütfen alanları kontrol edin", description: "Eksik veya hatalı bilgi var." });
    return ok;
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validateLoginForm()) return;

    setLoading(true);
    setNotice({ type: "info", title: "Giriş yapılıyor", description: "Bilgileriniz doğrulanıyor..." });

    try {
      startNamedFlow("login", { method: "password", email: formData.email });
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: formData.email.trim(),
        password: formData.password,
      });

      if (authError) {
        if (authError.message.includes("Email not confirmed")) {
          setMode("wait");
          setVerifyEmail(formData.email.trim());
          setNotice({ type: "warning", title: "E-posta doğrulaması gerekli", description: "Gelen kutunuzu ve spam klasörünü kontrol edin." });
          toast.info("E-postanızı doğrulayın");
          return;
        }
        throw authError;
      }

      if (!authData?.user?.id) throw new Error("Giriş başarısız. Lütfen tekrar deneyin.");

      const { data: factors } = await supabase.auth.mfa.listFactors();
      if (factors?.totp && factors.totp.length > 0) {
        const totpFactor = factors.totp[0];
        const deviceTrusted = await isDeviceTrusted(authData.user.id);

        if (deviceTrusted) {
          await completeSuccessfulLogin(authData.user.id);
          return;
        }

        const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: totpFactor.id });
        if (challengeError) throw challengeError;

        setFactorId(totpFactor.id);
        setChallengeId(challengeData.id);
        setPendingUserId(authData.user.id);
        setMfaCode("");
        setTrustDevice(false);
        setMode("mfa");
        setNotice({ type: "warning", title: "Ek doğrulama gerekli", description: "Yeni cihaz algılandı. 6 haneli kodu girin." });
        toast.info("2FA kodu gerekli", { description: "Yeni cihaz tespit edildi" });
        return;
      }

      await completeSuccessfulLogin(authData.user.id);
    } catch (error: unknown) {
      const details = getUserFacingError(error);
      toast.error(details.title, { description: getUserFacingErrorDescription(error) });
      setNotice({ type: details.severity, title: details.title, description: getUserFacingErrorDescription(error) });
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (event: React.FormEvent) => {
    event.preventDefault();
    setFieldError("mfaCode", undefined);

    if (!mfaCode || mfaCode.length !== 6) {
      setFieldError("mfaCode", "Lütfen 6 haneli kod girin.");
      setNotice({ type: "error", title: "Kod eksik", description: "Authenticator kodu 6 haneli olmalı." });
      toast.error("6 haneli kod girin");
      return;
    }

    if (!factorId || !challengeId) {
      setNotice({ type: "error", title: "2FA verisi eksik", description: "Lütfen giriş akışını yeniden başlatın." });
      toast.error("2FA verisi eksik");
      return;
    }

    setLoading(true);
    setNotice({ type: "info", title: "Doğrulanıyor", description: "2FA kodu doğrulanıyor..." });

    try {
      const { data, error } = await supabase.auth.mfa.verify({ factorId, challengeId, code: mfaCode });
      if (error) throw error;

      if (trustDevice && pendingUserId) {
        await trustCurrentDevice(pendingUserId);
        toast.success("Cihaz güvenilir olarak işaretlendi");
      }

      if (data.user) {
        await completeSuccessfulLogin(data.user.id);
        return;
      }
    } catch (error: unknown) {
      const details = getUserFacingError(error);
      const description = getUserFacingErrorDescription(error);
      setFieldError("mfaCode", `${details.title}. ${details.action}`);
      setNotice({ type: details.severity, title: details.title, description });
      toast.error(details.title, { description });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validateRegisterForm()) return;

    setLoading(true);
    setNotice({ type: "info", title: "Hesap oluşturuluyor", description: "Bilgileriniz kaydediliyor..." });

    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: formData.email.trim(),
        password: formData.password,
        options: {
          emailRedirectTo: authCallbackRedirect,
          data: {
            full_name: formData.fullName.trim(),
            account_type: "individual",
            consent_data_processing: formData.consentDataProcessing,
            consent_marketing: formData.consentMarketing,
            consent_version: "v1.0",
            consent_date: new Date().toISOString(),
          },
        },
      });

      if (authError) throw new Error(`Hesap oluşturulamadı: ${authError.message}`);
      if (!authData?.user?.id) throw new Error("Kullanıcı oluşturulamadı");

      setVerifyEmail(formData.email.trim());
      setMode("wait");
      toast.success("Kayıt başarılı!", { description: "E-postanızı kontrol edin" });
      setNotice({ type: "success", title: "Kayıt başarılı", description: "Giriş yapabilmek için e-postanızı doğrulayın." });
    } catch (error: unknown) {
      const details = getUserFacingError(error);
      toast.error(details.title, { description: getUserFacingErrorDescription(error) });
      setNotice({ type: details.severity, title: details.title, description: getUserFacingErrorDescription(error) });
    } finally {
      setLoading(false);
    }
  };

  const handleResendEmail = async () => {
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: verifyEmail,
        options: { emailRedirectTo: authCallbackRedirect },
      });
      if (error) throw error;

      setResendCountdown(60);
      toast.success("E-posta yeniden gönderildi");
      setNotice({ type: "success", title: "E-posta yeniden gönderildi", description: "Gelen kutunuzu ve spam klasörünü kontrol edin." });
    } catch (error: unknown) {
      const details = getUserFacingError(error);
      toast.error(details.title, { description: getUserFacingErrorDescription(error) });
      setNotice({ type: details.severity, title: details.title, description: getUserFacingErrorDescription(error) });
    }
  };

  const handleForgotPassword = async () => {
    setFieldError("forgotEmail", undefined);
    const email = (forgotEmail || formData.email).trim();

    if (!email) {
      setFieldError("forgotEmail", "E-posta gerekli.");
      toast.error("E-posta girin");
      return;
    }
    if (!validateEmail(email)) {
      setFieldError("forgotEmail", "Geçerli bir e-posta adresi girin.");
      toast.error("Geçerli e-posta girin");
      return;
    }

    setLoading(true);
    setNotice({ type: "info", title: "Sıfırlama e-postası gönderiliyor", description: "Lütfen bekleyin..." });

    try {
      const redirectTo = `${appOrigin}/auth/callback`;
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;

      toast.success("Eğer bu e-posta kayıtlıysa, sıfırlama bağlantısı gönderildi.");
      setNotice({
        type: "success",
        title: "E-posta gönderildi",
        description: "Eğer hesap varsa, şifre sıfırlama bağlantısı gelen kutunuza ulaşacaktır.",
      });
      setForgotOpen(false);
      setForgotEmail("");
    } catch (error: unknown) {
      const details = getUserFacingError(error);
      toast.error(details.title, { description: getUserFacingErrorDescription(error) });
      setNotice({ type: details.severity, title: details.title, description: getUserFacingErrorDescription(error) });
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    if (isAdminEntry && next === "register") return;

    setMode(next);
    clearAllErrors();
    setForgotOpen(false);

    if (next === "login") {
      setNotice(
        isAdminEntry
          ? {
              type: "info",
              title: "Platform sahibi girişi",
              description: "Bu ekran yalnızca yayın, ilan ve platform yönetimi yetkisi olan hesaplar içindir.",
            }
          : {
              type: "info",
              title: "Güvenli giriş",
              description: "Hesabınıza güvenli şekilde erişin. Şüpheli cihazlarda ek doğrulama otomatik devreye girer.",
            },
      );
    } else if (next === "register") {
      setNotice({ type: "info", title: "Yeni hesap oluştur", description: "Hesabınızı oluşturun ve İSG süreçlerinizi dakikalar içinde yönetmeye başlayın." });
    }
  };

  const activeHeading =
    isAdminEntry
      ? "Platform Sahibi Girişi"
      : mode === "register"
      ? "İSGVizyon'a başlayın"
      : mode === "mfa"
        ? "Ek doğrulama"
        : mode === "wait"
          ? "E-postanızı kontrol edin"
          : "Tekrar Hoş Geldiniz!";

  const activeEyebrow = isAdminEntry ? "Yönetim paneli" : mode === "register" ? "Yeni hesabınızı oluşturun" : "Hesabınıza giriş yapın";

  return (
    <div
      data-auth-root="true"
      className="auth-ii auth-minimal-surface fixed inset-0 isolate h-dvh w-full max-w-full overflow-y-auto bg-background text-foreground"
    >
      <div className="grid min-h-dvh w-full lg:grid-cols-2">
        <section className="isgvizyon-auth-showcase relative hidden min-h-dvh flex-col justify-center bg-sidebar px-10 py-12 lg:flex xl:px-16">
          <div className="mx-auto w-full max-w-md">
            <Wordmark light />
            <h2 className="mt-10 text-[32px] font-semibold leading-tight text-[hsl(var(--sidebar-foreground))]">Saha, risk ve evrak aynı operasyon dilinde.</h2>
            <p className="mt-3 text-sm leading-6 text-[hsl(var(--sidebar-muted))]">Risk analizi, çalışan yönetimi, eğitim planları, sertifikalar ve doküman süreçlerini tek merkezden yönetin.</p>
            <ul className="mt-8 space-y-4">
              <li className="flex items-start gap-3 text-sm text-[hsl(var(--sidebar-foreground))]">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--sidebar-hover))] text-[hsl(var(--sidebar-primary))]">
                  <Building2 className="h-4 w-4" />
                </span>
                Firma ve çalışan kayıtları
              </li>
              <li className="flex items-start gap-3 text-sm text-[hsl(var(--sidebar-foreground))]">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--sidebar-hover))] text-[hsl(var(--sidebar-primary))]">
                  <ClipboardCheck className="h-4 w-4" />
                </span>
                Risk değerlendirme ve DÖF takibi
              </li>
              <li className="flex items-start gap-3 text-sm text-[hsl(var(--sidebar-foreground))]">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--sidebar-hover))] text-[hsl(var(--sidebar-primary))]">
                  <FileText className="h-4 w-4" />
                </span>
                Eğitim, sertifika ve doküman süreçleri
              </li>
            </ul>
          </div>
        </section>

        <section className="flex min-h-dvh w-full items-center justify-center bg-background px-4 py-8 sm:px-8">
          <div className="isgvizyon-auth-card mx-auto w-full max-w-[420px]">
                <div className={cn("space-y-5", mode === "register" && "space-y-3")}>
                  <div className="lg:hidden">
                    <Wordmark />
                    <p className="mt-2 text-sm text-muted-foreground">{isAdminEntry ? "Platform yönetimi" : "İSG yönetim platformu"}</p>
                  </div>

                  <div>
                    <p className="text-sm font-medium text-primary">{activeEyebrow}</p>
                    <h1 className={cn("mt-2 text-[22px] font-semibold tracking-tight text-foreground", mode === "register" && "text-xl")}>{activeHeading}</h1>
                    <p className={cn("mt-2 text-sm leading-6 text-muted-foreground", mode === "register" && "leading-5")}>
                      {isAdminEntry
                        ? "Platform sahibi hesabınızla giriş yaparak ilan, yorum ve yayın yönetimi paneline devam edin."
                        : "Hesabınıza giriş yaparak İSGVizyon panelinize devam edin."}
                    </p>
                  </div>
                </div>

                <div>
                  {notice && mode !== "register" ? (
                    <div className="mb-5">
                      <Notice type={notice.type} title={notice.title} description={notice.description} />
                    </div>
                  ) : null}

                  {mode === "login" && (
                    <AnimatedPanel activeKey="login">
                      <form onSubmit={handleLogin} className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="login-email" className="flex items-center gap-2 text-sm font-medium text-foreground">
                            <Mail className="h-4 w-4 text-muted-foreground" />
                            E-posta adresi
                          </Label>
                          <FancyInput icon={<Mail className="h-4 w-4" />} error={fieldErrors.email}>
                            <Input
                              id="login-email"
                              type="email"
                              name="email"
                              value={formData.email}
                              onChange={handleInputChange}
                              placeholder="ornek@firma.com"
                              className="h-12 border-0 bg-transparent text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
                              disabled={isBusy}
                              required
                              autoComplete="email"
                            />
                          </FancyInput>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="login-password" className="flex items-center gap-2 text-sm font-medium text-foreground">
                            <Lock className="h-4 w-4 text-muted-foreground" />
                            Şifre
                          </Label>
                          <div className="relative">
                            <FancyInput icon={<Lock className="h-4 w-4" />} error={fieldErrors.password}>
                              <Input
                                id="login-password"
                                type={showPassword ? "text" : "password"}
                                name="password"
                                value={formData.password}
                                onChange={handleInputChange}
                                placeholder="Şifrenizi girin"
                                className="h-12 border-0 bg-transparent pr-10 text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
                                disabled={isBusy}
                                required
                                autoComplete="current-password"
                              />
                            </FancyInput>
                            <button
                              type="button"
                              onClick={() => setShowPassword((value) => !value)}
                              className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition hover:text-foreground"
                              aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                              disabled={isBusy}
                            >
                              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>

                          <div className="flex items-center justify-between">
                            <label className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground">
                              <input type="checkbox" className="h-3.5 w-3.5 rounded border-border accent-primary" />
                              Beni hatırla
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setForgotOpen((value) => !value);
                                setForgotEmail(formData.email.trim());
                                setFieldError("forgotEmail", undefined);
                              }}
                              className="min-h-11 text-xs font-medium text-foreground transition hover:text-muted-foreground"
                              disabled={isBusy}
                            >
                              Şifremi sıfırla
                            </button>
                          </div>
                        </div>

                        {forgotOpen ? (
                          <div className="space-y-3 rounded-xl border border-border bg-secondary p-4">
                            <div className="flex items-start gap-3">
                              <KeyRound className="mt-0.5 h-4 w-4 text-foreground" />
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-foreground">Şifre sıfırlama</div>
                                <div className="mt-1 text-xs leading-5 text-muted-foreground">
                                  E-posta adresinizi girin. Eğer hesap varsa, sıfırlama bağlantısı gönderilecektir.
                                </div>
                              </div>
                            </div>
                            <FancyInput icon={<Mail className="h-4 w-4" />} error={fieldErrors.forgotEmail}>
                              <Input
                                id="forgot-email"
                                name="forgotEmail"
                                type="email"
                                value={forgotEmail}
                                onChange={(event) => {
                                  setForgotEmail(event.target.value);
                                  setFieldError("forgotEmail", undefined);
                                }}
                                placeholder="ornek@firma.com"
                                className="h-10 border-0 bg-transparent text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
                                disabled={isBusy}
                                autoComplete="email"
                              />
                            </FancyInput>
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                onClick={() => void handleForgotPassword()}
                                disabled={isBusy}
                                className="h-10 flex-1 rounded-xl bg-primary text-primary-foreground hover:brightness-110"
                              >
                                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRight className="mr-2 h-4 w-4" />}
                                Gönder
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => setForgotOpen(false)}
                                className="h-10 rounded-lg border-border bg-card text-foreground hover:bg-secondary"
                              >
                                İptal
                              </Button>
                            </div>
                          </div>
                        ) : null}

                        <Button
                          type="submit"
                          disabled={isBusy}
                          className={cn(
                            "auth-minimal-primary h-12 w-full rounded-lg bg-primary font-semibold text-primary-foreground hover:brightness-110 disabled:opacity-60",
                            "bg-primary text-primary-foreground hover:brightness-110",
                          )}
                        >
                          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                          {loading ? "Giriş yapılıyor..." : isAdminEntry ? "Platform Paneline Gir" : "Giriş Yap"}
                        </Button>

                        {isAdminEntry ? (
                          <div className="rounded-2xl border border-border bg-secondary p-4 text-xs leading-5 text-foreground">
                            Bu alan yalnızca platform sahibine açıktır. Yetkisi olmayan hesaplar giriş yaptıktan sonra otomatik olarak reddedilir.
                          </div>
                        ) : (
                          <>
                            <div className="relative py-1">
                              <div className="absolute inset-0 flex items-center">
                                <span className="w-full border-t border-border" />
                              </div>
                              <div className="relative flex justify-center text-xs text-muted-foreground">
                                <span className="bg-background px-3">veya</span>
                              </div>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => void handleGoogleLogin()}
                              className="h-12 w-full rounded-lg border border-border bg-card text-foreground shadow-sm hover:bg-secondary"
                            >
                              {googleLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <GoogleIcon />}
                              {googleLoading ? "Yönlendiriliyor..." : "Google ile giriş yap"}
                            </Button>

                            <p className="text-sm text-muted-foreground">
                              Hesabınız yok mu?{" "}
                              <button type="button" onClick={() => switchMode("register")} disabled={isBusy} className="min-h-11 font-bold text-foreground hover:text-muted-foreground">
                                Kayıt Ol
                              </button>
                            </p>

                          </>
                        )}

                        {isAdminEntry ? (
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => navigate("/auth")}
                            className="h-11 w-full rounded-xl text-foreground hover:bg-secondary hover:text-foreground"
                          >
                            Normal kullanıcı girişine dön
                          </Button>
                        ) : null}
                      </form>
                    </AnimatedPanel>
                  )}

                  {mode === "register" && (
                    <AnimatedPanel activeKey="register">
                      <form onSubmit={handleRegister} className="space-y-3 pb-1">
                        <div className="space-y-1.5">
                          <Label htmlFor="register-name" className="flex items-center gap-2 text-sm font-medium text-foreground">
                            <User className="h-4 w-4 text-muted-foreground" />
                            Ad Soyad
                          </Label>
                          <FancyInput icon={<User className="h-4 w-4" />} error={fieldErrors.fullName}>
                            <Input
                              id="register-name"
                              type="text"
                              name="fullName"
                              value={formData.fullName}
                              onChange={handleInputChange}
                              placeholder="Örn: Ahmet Yılmaz"
                              className="h-11 border-0 bg-transparent text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
                              disabled={isBusy}
                              required
                              autoComplete="name"
                            />
                          </FancyInput>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="register-email" className="flex items-center gap-2 text-sm font-medium text-foreground">
                            <Mail className="h-4 w-4 text-muted-foreground" />
                            E-posta
                          </Label>
                          <FancyInput icon={<Mail className="h-4 w-4" />} error={fieldErrors.email}>
                            <Input
                              id="register-email"
                              type="email"
                              name="email"
                              value={formData.email}
                              onChange={handleInputChange}
                              placeholder="ornek@firma.com"
                              className="h-11 border-0 bg-transparent text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
                              disabled={isBusy}
                              required
                              autoComplete="email"
                            />
                          </FancyInput>
                        </div>

                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="register-password" className="flex items-center gap-2 text-sm font-medium text-foreground">
                              <Lock className="h-4 w-4 text-muted-foreground" />
                              Şifre
                            </Label>
                            <FancyInput icon={<Lock className="h-4 w-4" />} error={fieldErrors.password}>
                              <Input
                                id="register-password"
                                type={showRegisterPassword ? "text" : "password"}
                                name="password"
                                value={formData.password}
                                onChange={handleInputChange}
                                placeholder="••••••••"
                                className="h-11 border-0 bg-transparent text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
                                disabled={isBusy}
                                required
                                autoComplete="new-password"
                              />
                            </FancyInput>
                            {fieldErrors.password ? null : <StrengthBar password={formData.password} />}
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor="register-password-confirm" className="flex items-center gap-2 text-sm font-medium text-foreground">
                              <Lock className="h-4 w-4 text-muted-foreground" />
                              Şifre Tekrar
                            </Label>
                            <FancyInput icon={<Lock className="h-4 w-4" />} error={fieldErrors.passwordConfirm}>
                              <Input
                                id="register-password-confirm"
                                type={showRegisterPassword ? "text" : "password"}
                                name="passwordConfirm"
                                value={formData.passwordConfirm}
                                onChange={handleInputChange}
                                placeholder="••••••••"
                                className="h-11 border-0 bg-transparent text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
                                disabled={isBusy}
                                required
                                autoComplete="new-password"
                              />
                            </FancyInput>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary px-3 py-2.5">
                          <Checkbox
                            id="show-register-password"
                            checked={showRegisterPassword}
                            onCheckedChange={(checked) => setShowRegisterPassword(Boolean(checked))}
                            disabled={isBusy}
                          />
                          <Label htmlFor="show-register-password" className="cursor-pointer text-sm text-foreground">
                            Şifreyi göster
                          </Label>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-start gap-3 rounded-lg border border-border bg-secondary px-3 py-2.5">
                            <Checkbox
                              id="consentDataProcessing"
                              checked={formData.consentDataProcessing}
                              onCheckedChange={(checked) => {
                                setFormData((prev) => ({ ...prev, consentDataProcessing: Boolean(checked) }));
                                setFieldError("consentDataProcessing", undefined);
                              }}
                              disabled={isBusy}
                              className="mt-1"
                            />
                            <div className="flex-1">
                              <Label htmlFor="consentDataProcessing" className="cursor-pointer text-xs leading-5 text-foreground">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.preventDefault();
                                    setShowKvkkModal(true);
                                  }}
                                  className="font-semibold text-foreground underline decoration-border hover:text-muted-foreground"
                                >
                                  KVKK Aydınlatma Metni
                                </button>{" "}
                                ve{" "}
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.preventDefault();
                                    setShowTermsModal(true);
                                  }}
                                  className="font-semibold text-foreground underline decoration-border hover:text-muted-foreground"
                                >
                                  Kullanıcı Sözleşmesi
                                </button>{" "}
                                metinlerini okudum, kişisel verilerimin işlenmesini onaylıyorum.
                              </Label>
                              {fieldErrors.consentDataProcessing ? <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.consentDataProcessing}</p> : null}
                            </div>
                          </div>

                          <div className="flex items-start gap-3 rounded-lg border border-border bg-secondary px-3 py-2.5">
                            <Checkbox
                              id="consentMarketing"
                              checked={formData.consentMarketing}
                              onCheckedChange={(checked) => setFormData((prev) => ({ ...prev, consentMarketing: Boolean(checked) }))}
                              disabled={isBusy}
                              className="mt-1"
                            />
                            <Label htmlFor="consentMarketing" className="flex-1 cursor-pointer text-xs leading-5 text-foreground">
                              İndirimler, yeni özellikler ve İSG sektörel güncellemeleri hakkında e-posta almayı kabul ediyorum. (Opsiyonel)
                            </Label>
                          </div>
                        </div>

                        <Button
                          type="submit"
                          disabled={isBusy}
                          className="auth-minimal-primary h-11 w-full rounded-xl bg-primary font-semibold text-primary-foreground hover:brightness-110 disabled:opacity-60"
                        >
                          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                          {loading ? "Kayıt ediliyor..." : "Hesabı Oluştur"}
                        </Button>

                        <p className="text-sm text-muted-foreground">
                          Zaten hesabınız var mı?{" "}
                          <button type="button" onClick={() => switchMode("login")} disabled={isBusy} className="font-bold text-foreground hover:text-muted-foreground">
                            Giriş Yap
                          </button>
                        </p>
                      </form>
                    </AnimatedPanel>
                  )}

                  {mode === "mfa" && (
                    <AnimatedPanel activeKey="mfa">
                      <form onSubmit={(event) => void handleVerify2FA(event)} className="space-y-6">
                        <div className="text-center">
                          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-sm">
                            <Shield className="h-8 w-8 text-primary-foreground" />
                          </div>
                          <h2 className="text-xl font-bold text-foreground">2FA Doğrulama</h2>
                          <p className="mt-1 text-sm text-muted-foreground">Authenticator uygulamanızdan 6 haneli kodu girin.</p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="mfa-code" className="text-sm font-medium text-foreground">
                            Doğrulama Kodu
                          </Label>
                          <FancyInput icon={<Shield className="h-4 w-4" />} error={fieldErrors.mfaCode}>
                            <Input
                              id="mfa-code"
                              type="text"
                              value={mfaCode}
                              onChange={(event) => {
                                const value = event.target.value.replace(/\D/g, "").slice(0, 6);
                                setMfaCode(value);
                                setFieldError("mfaCode", undefined);
                              }}
                              placeholder="123456"
                              className="h-12 border-0 bg-transparent text-center font-mono text-2xl tracking-widest text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
                              maxLength={6}
                              autoFocus
                              disabled={isBusy}
                              inputMode="numeric"
                            />
                          </FancyInput>
                        </div>

                        <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary p-3">
                          <Checkbox id="trust" checked={trustDevice} onCheckedChange={(checked) => setTrustDevice(Boolean(checked))} disabled={isBusy} />
                          <Label htmlFor="trust" className="flex-1 cursor-pointer text-sm text-foreground">
                            <div className="flex items-center gap-2">
                              <CheckCircle className="h-4 w-4 text-[hsl(var(--success))]" />
                              Bu cihazı 30 gün güvenilir olarak işaretle
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">Ortak cihazlarda işaretlemeyin.</div>
                          </Label>
                        </div>

                        <Button
                          type="submit"
                          disabled={loading || mfaCode.length !== 6}
                          className="auth-minimal-primary h-12 w-full rounded-2xl bg-primary text-primary-foreground hover:brightness-110"
                        >
                          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                          {loading ? "Doğrulanıyor..." : "Doğrula ve Giriş Yap"}
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => {
                            switchMode("login");
                            setMfaCode("");
                            setTrustDevice(false);
                            setFactorId(null);
                            setChallengeId(null);
                            setPendingUserId(null);
                          }}
                          className="w-full text-foreground hover:text-foreground"
                          disabled={isBusy}
                        >
                          Geri Dön
                        </Button>
                      </form>
                    </AnimatedPanel>
                  )}

                  {mode === "wait" && (
                    <AnimatedPanel activeKey="wait">
                      <div className="space-y-6">
                        <div className="text-center">
                          <CheckCircle2 className="mx-auto mb-4 h-16 w-16 text-[hsl(var(--success))]" />
                          <h2 className="text-xl font-bold text-foreground">E-postanızı Kontrol Edin</h2>
                          <p className="mt-2 break-all text-sm text-muted-foreground">{verifyEmail}</p>
                        </div>

                        <div className="flex gap-2 rounded-lg border border-border bg-[hsl(var(--warning-soft))] p-3">
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--warning))]" />
                          <p className="text-xs text-foreground">E-posta birkaç dakika içinde ulaşmalı. Spam/Junk klasörünü de kontrol edin.</p>
                        </div>

                        <Button
                          onClick={handleResendEmail}
                          disabled={resendCountdown > 0 || isBusy}
                          variant="outline"
                          className="w-full rounded-lg border-border bg-card text-foreground hover:bg-secondary"
                        >
                          {resendCountdown > 0 ? <Clock className="mr-2 h-4 w-4" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                          {resendCountdown > 0 ? `E-postayı yeniden gönder (${resendCountdown}s)` : "E-postayı Yeniden Gönder"}
                        </Button>

                        <Button onClick={() => switchMode("login")} variant="ghost" className="w-full text-foreground hover:text-foreground" disabled={isBusy}>
                          ← Giriş Sayfasına Dön
                        </Button>
                      </div>
                    </AnimatedPanel>
                  )}
                </div>

                <p className="text-center text-xs text-muted-foreground">© 2026 İSGVizyon. Tüm hakları saklıdır.</p>
              </div>
            </section>
      </div>

      <Dialog open={showKvkkModal} onOpenChange={setShowKvkkModal}>
        <DialogContent className="max-h-[80vh] max-w-2xl overflow-y-auto border-border bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-xl text-foreground">KVKK Aydınlatma Metni</DialogTitle>
            <DialogDescription className="text-muted-foreground">Kişisel verilerinizin işlenmesi hakkında bilgilendirme.</DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4 text-sm leading-relaxed">
            <h4 className="font-semibold text-foreground">1. Veri Sorumlusu</h4>
            <p>İSGVizyon İSG Platformu veri sorumlusu olarak, 6698 sayılı KVKK kapsamında kişisel verilerinizi işlemektedir.</p>
            <h4 className="mt-4 font-semibold text-foreground">2. İşlenen Kişisel Veriler ve Amaçları</h4>
            <p>Ad, soyad, e-posta ve çalıştığınız kurum bilgileri; platform hizmetlerinin sunulması, risk değerlendirmelerinin yapılması ve yasal yükümlülüklerin yerine getirilmesi amacıyla işlenir.</p>
            <h4 className="mt-4 font-semibold text-foreground">3. Veri Güvenliği</h4>
            <p>Verileriniz, rol tabanlı erişim kontrolü ve şifreleme yöntemleriyle yüksek güvenlik standartlarında korunmaktadır.</p>
            <h4 className="mt-4 font-semibold text-foreground">4. Haklarınız</h4>
            <p>KVKK Madde 11 kapsamında verilerinizin silinmesini, güncellenmesini veya dışa aktarılmasını talep etme hakkına sahipsiniz.</p>
          </div>
          <div className="mt-6 flex justify-end">
            <Button onClick={() => setShowKvkkModal(false)} className="bg-primary text-primary-foreground hover:brightness-110">
              Okudum, Anladım
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showTermsModal} onOpenChange={setShowTermsModal}>
        <DialogContent className="max-h-[80vh] max-w-2xl overflow-y-auto border-border bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-xl text-foreground">Kullanıcı Sözleşmesi</DialogTitle>
            <DialogDescription className="text-muted-foreground">Platformun kullanım koşulları ve hizmet şartları.</DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4 text-sm leading-relaxed">
            <h4 className="font-semibold text-foreground">1. Taraflar ve Kapsam</h4>
            <p>Bu sözleşme, İSGVizyon platformunu kullanan bireysel uzmanlar ve kurumsal OSGB'ler ile platform yönetimi arasındaki kullanım şartlarını belirler.</p>
            <h4 className="mt-4 font-semibold text-foreground">2. Hizmet Kullanımı</h4>
            <p>Kullanıcı, platforma girdiği verilerin doğruluğundan bizzat sorumludur. Platformdaki mevzuat içerikleri bilgilendirme amaçlıdır.</p>
            <h4 className="mt-4 font-semibold text-foreground">3. Fikri Mülkiyet</h4>
            <p>Uygulama içindeki AI analiz algoritmaları, risk matrisi tasarımları ve arayüz öğeleri İSGVizyon'a aittir.</p>
            <h4 className="mt-4 font-semibold text-foreground">4. Sözleşme Feshi</h4>
            <p>Kullanıcı dilediği zaman aboneliğini iptal edebilir ve verilerinin dışa aktarımını talep edebilir.</p>
          </div>
          <div className="mt-6 flex justify-end">
            <Button onClick={() => setShowTermsModal(false)} className="bg-primary text-primary-foreground hover:brightness-110">
              Okudum, Anladım
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
