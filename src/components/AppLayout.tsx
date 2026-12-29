import { ThemeMenu } from "@/components/ThemeMenu";
import { AppSidebar } from "@/components/AppSidebar";
import NotificationBell from "@/components/NotificationBell";
import { OrganizationCreateButton } from "@/components/OrganizationCreateButton";
import { SubscriptionBanner } from "@/components/SubscriptionBanner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/hooks/useSubscription";
import { cn } from "@/lib/utils";
import { ChevronRight, LayoutDashboard, LogOut, Settings, ShieldCheck, Sparkles, User } from "lucide-react";
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const routeMeta = [
  { match: "/dashboard", label: "Ana Panel", section: "İSGVİZYON" },
  { match: "/companies", label: "Firma Yönetimi", section: "Operasyon" },
  { match: "/employees", label: "Çalışan Yönetimi", section: "Operasyon" },
  { match: "/capa", label: "DÖF Yönetimi", section: "Risk ve Güvenlik" },
  { match: "/risk", label: "Risk Yönetimi", section: "Risk ve Güvenlik" },
  { match: "/adep", label: "Acil Durum Planları", section: "Planlama" },
  { match: "/reports", label: "AI Saha Analizi", section: "Dokümantasyon" },
  { match: "/inspections", label: "Denetimler", section: "Operasyon Takibi" },
  { match: "/document-analysis", label: "Yapay Zeka Raporları", section: "Dokümantasyon" },
  { match: "/incidents", label: "İş Kazası / Ramak Kala", section: "Risk ve Güvenlik" },
  { match: "/incident-reports", label: "İş Kazası Raporu", section: "Formlar ve Belgeler" },
  { match: "/ppe-management", label: "KKD Zimmet", section: "Operasyon Takibi" },
  { match: "/osgb", label: "OSGB Operasyon", section: "Kurumsal Yönetim" },
  { match: "/settings", label: "Ayarlar", section: "Sistem" },
  { match: "/profile", label: "Profil", section: "Hesap" },
];

const DESKTOP_SIDEBAR_WIDTH = "17rem";
const DESKTOP_SIDEBAR_COLLAPSED_WIDTH = "4.25rem";
const NAVBAR_HEIGHT = "5.25rem";

function AppLayoutShell({ children }: { children: React.ReactNode }) {
  const { state } = useSidebar();
  const { user, profile, signOut } = useAuth();
  const { plan, status, isPaidPlan, canAccessOsgb, loading: subscriptionLoading } = useSubscription();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const getUserInitials = () => {
    if (!user?.email) return "U";
    return user.email.substring(0, 2).toUpperCase();
  };

  const activeMeta =
    routeMeta.find((item) => location.pathname.startsWith(item.match)) ?? {
      label: "Operasyon Merkezi",
      section: "İSGVizyon",
    };

  const userDisplayName =
    user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Kullanıcı";
  const membershipLabel = plan === "osgb" ? "OSGB" : plan === "premium" ? "Premium" : null;
  const isCollapsed = state === "collapsed";
  const desktopOffset = isCollapsed ? DESKTOP_SIDEBAR_COLLAPSED_WIDTH : DESKTOP_SIDEBAR_WIDTH;
  const showOrganizationCreateCta = !subscriptionLoading && !profile?.organization_id && canAccessOsgb;

  useEffect(() => {
    console.log("AppLayoutShell MOUNTED", {
      pathname: location.pathname,
    });

    return () => {
      console.log("AppLayoutShell UNMOUNTED", {
        pathname: location.pathname,
      });
    };
  }, []);

  return (
    <div className="min-h-dvh w-full max-w-full bg-background">
      <AppSidebar />

      <div
        className={cn("relative min-h-screen transition-[padding] duration-200 ease-linear", "md:pl-0")}
        style={{ paddingLeft: 0 }}
      >
        <div
          className="relative z-0 min-w-0 hidden md:block"
          style={{
            paddingLeft: desktopOffset,
          }}
        >
          <header
            className="fixed right-0 top-0 z-50 border-b border-border/60 bg-card px-4 py-3 shadow-[0_18px_48px_-36px_rgba(15,23,42,0.22)] backdrop-blur-2xl lg:px-6"
            style={{
              left: desktopOffset,
              height: NAVBAR_HEIGHT,
            }}
          >

            <div className="relative flex h-full items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-[linear-gradient(135deg,hsl(var(--primary)/0.22),rgba(255,255,255,0.92))] shadow-[0_16px_38px_-24px_hsl(var(--primary)/0.85)] dark:bg-[linear-gradient(135deg,hsl(var(--primary)/0.28),rgba(15,23,42,0.96))]">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-normal text-muted-foreground">
                      <span>İSGVİZYON</span>
                      <ChevronRight className="h-3 w-3" />
                      <span className="truncate">{activeMeta.section}</span>
                    </div>
                    <div className="truncate text-lg font-semibold tracking-normal text-foreground">
                      {activeMeta.label}
                    </div>
                  </div>
                </div>
              </div>

              <div className="hidden items-center gap-2 xl:flex">
                <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-medium text-success">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Sistem hazır
                </div>
                {isPaidPlan && status !== "past_due" && membershipLabel && (
                  <div className="flex items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-xs font-semibold">
                    <Sparkles className="h-3.5 w-3.5" />
                    {membershipLabel} aktif
                  </div>
                )}

              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={() => navigate("/dashboard")}
                  className="hidden h-10 rounded-lg xl:inline-flex"
                >
                  <LayoutDashboard className="mr-2 h-4 w-4" />
                  Panel
                </Button>
                {showOrganizationCreateCta ? <OrganizationCreateButton nextPath="/osgb" className="hidden xl:inline-flex" /> : null}
                <div className="hidden items-center gap-1 md:flex">
                  <ThemeMenu />
                  <NotificationBell />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      className="relative h-auto rounded-lg border border-border/70 bg-background/82 px-2 py-2 shadow-sm transition hover:bg-accent/60"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 ring-2 ring-primary/15">
                          <AvatarImage src={user?.user_metadata?.avatar_url} alt={user?.email} />
                          <AvatarFallback className="bg-primary text-primary-foreground">
                            {getUserInitials()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="hidden text-left sm:block">
                          <div className="max-w-[10rem] truncate text-sm font-semibold text-foreground">
                            {userDisplayName}
                          </div>
                          <div className="text-[11px] text-muted-foreground">Hesap ve tercihler</div>
                        </div>
                      </div>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-64 rounded-lg border border-border/70 p-2" align="end">
                    <DropdownMenuLabel className="rounded-xl bg-muted/40 px-3 py-3 font-normal">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10">
                          <AvatarImage src={user?.user_metadata?.avatar_url} alt={user?.email} />
                          <AvatarFallback className="bg-primary text-primary-foreground">
                            {getUserInitials()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold leading-none text-foreground">
                            {userDisplayName}
                          </p>
                          <p className="mt-1 truncate text-xs leading-none text-muted-foreground">
                            {user?.email}
                          </p>
                        </div>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => navigate("/profile")} className="rounded-xl">
                      <User className="mr-2 h-4 w-4" />
                      Profil
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate("/settings")} className="rounded-xl">
                      <Settings className="mr-2 h-4 w-4" />
                      Ayarlar
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={handleSignOut}
                      className="rounded-xl text-destructive focus:text-destructive"
                    >
                      <LogOut className="mr-2 h-4 w-4" />
                      Çıkış Yap
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          <main
            className="relative z-0 min-h-screen min-w-0 w-full flex-1 overflow-y-auto bg-transparent"
            style={{
              paddingTop: NAVBAR_HEIGHT,
            }}
          >
            <SubscriptionBanner />

            <div className="relative z-0 w-full min-w-0 p-3 pt-3 sm:p-4 lg:p-6 lg:pt-4">
              <div className="app-page-surface relative z-0 min-w-0 max-w-full px-1 py-1 lg:px-2 lg:py-2">
                {children}
              </div>
            </div>
          </main>
        </div>

        <div className="relative z-0 min-w-0 max-w-full md:hidden">
          <header className="sticky top-0 z-50 border-b border-border/60 bg-card px-3 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-2xl">

            <div className="relative flex min-w-0 flex-wrap items-center justify-between gap-1">
              <div className="flex min-w-0 items-center gap-2">
                <SidebarTrigger className="ui-icon-button h-10 w-10 shrink-0 rounded-lg border border-border/70 bg-background/80 text-foreground shadow-sm hover:bg-accent" />
                <div className="min-w-0">
                  <div className="hidden min-w-0 items-center gap-2 text-[11px] font-semibold uppercase tracking-normal text-muted-foreground min-[390px]:flex">
                    <span className="shrink-0">İSGVİZYON</span>
                    <ChevronRight className="h-3 w-3 shrink-0" />
                    <span className="truncate">{activeMeta.section}</span>
                  </div>
                  <div className="truncate text-base font-semibold tracking-normal text-foreground sm:text-lg">
                    {activeMeta.label}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  type="button"
                  onClick={() => navigate("/dashboard")}
                  aria-label="Panele git"
                  className="h-10 w-10 rounded-lg ui-icon-button p-0"
                >
                  <LayoutDashboard className="h-4 w-4" />
                </Button>
                {showOrganizationCreateCta ? <OrganizationCreateButton nextPath="/osgb" compact /> : null}
                <ThemeMenu />
                <NotificationBell />
              </div>
            </div>
          </header>

          <main className="relative z-0 min-h-dvh min-w-0 w-full max-w-full flex-1 overflow-y-auto bg-transparent pb-[env(safe-area-inset-bottom)]">
            <SubscriptionBanner />

            <div className="relative z-0 w-full min-w-0 p-2 pt-3">
              <div className="app-page-surface relative z-0 min-w-0 max-w-full px-1 py-1">
                {children}
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    console.log("AppLayout MOUNTED");
    return () => {
      console.log("AppLayout UNMOUNTED");
    };
  }, []);

  return (
    <SidebarProvider>
      <AppLayoutShell>{children}</AppLayoutShell>
    </SidebarProvider>
  );
}

