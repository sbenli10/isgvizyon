import { ThemeMenu } from "@/components/ThemeMenu";
import { AppSidebar } from "@/components/AppSidebar";
import { CommandPalette } from "@/components/CommandPalette";
import { useCommandPaletteState } from "@/hooks/useCommandPalette";
import { MobileBottomNav } from "@/components/MobileBottomNav";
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
import { breadcrumbsForPath } from "@/lib/appBreadcrumbs";
import { cn } from "@/lib/utils";
import { LogOut, Search, Settings, Sparkles, User } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

const DESKTOP_SIDEBAR_WIDTH = "15.5rem";
const DESKTOP_SIDEBAR_COLLAPSED_WIDTH = "4.25rem";
const NAVBAR_HEIGHT = "3.5rem";

function HeaderCrumbs() {
  const location = useLocation();
  const crumbs = breadcrumbsForPath(location.pathname, location.search);

  return (
    <nav aria-label="Sayfa konumu" className="hidden min-w-0 items-center gap-1 text-[12px] text-muted-foreground md:flex">
      {crumbs.map((crumb, index) => {
        const last = index === crumbs.length - 1;
        return (
          <span key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
            {index > 0 ? <span aria-hidden>/</span> : null}
            {crumb.href && !last ? (
              <Link to={crumb.href} className="truncate hover:text-foreground">
                {crumb.label}
              </Link>
            ) : (
              <span className={cn("truncate", last && "text-foreground")}>{crumb.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

function AppLayoutShell({ children }: { children: React.ReactNode }) {
  const { state } = useSidebar();
  const { user, profile, signOut } = useAuth();
  const { plan, status, isPaidPlan, canAccessOsgb, loading: subscriptionLoading } = useSubscription();
  const navigate = useNavigate();
  const location = useLocation();
  const palette = useCommandPaletteState();

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const getUserInitials = () => {
    if (!user?.email) return "U";
    return user.email.substring(0, 2).toUpperCase();
  };

  const crumbs = breadcrumbsForPath(location.pathname, location.search);
  const pageTitle = crumbs[crumbs.length - 1]?.label ?? "İSGVizyon";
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

  const userMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="relative h-9 rounded-lg px-1"
          aria-label="Kullanıcı menüsü"
        >
          <Avatar className="h-8 w-8">
            <AvatarImage src={user?.user_metadata?.avatar_url} alt={user?.email} />
            <AvatarFallback className="bg-secondary text-[11px] font-semibold text-foreground">
              {getUserInitials()}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64 rounded-lg border border-border p-2" align="end">
        <DropdownMenuLabel className="rounded-lg bg-secondary/60 px-3 py-3 font-normal">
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
        <DropdownMenuItem onClick={() => navigate("/profile")} className="rounded-lg">
          <User className="mr-2 h-4 w-4" />
          Profil
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/settings")} className="rounded-lg">
          <Settings className="mr-2 h-4 w-4" />
          Ayarlar
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleSignOut}
          className="rounded-lg text-destructive focus:text-destructive"
        >
          <LogOut className="mr-2 h-4 w-4" />
          Çıkış Yap
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="min-h-dvh w-full max-w-full bg-background">
      <AppSidebar />
      <CommandPalette open={palette.open} onOpenChange={palette.setOpen} />

      <div className="relative min-h-screen transition-[padding] duration-200 ease-linear">
        <div
          className="relative z-0 hidden min-w-0 md:block"
          style={{ paddingLeft: desktopOffset }}
        >
          <header
            className="fixed right-0 top-0 z-50 flex items-center border-b border-border bg-card px-3"
            style={{
              left: desktopOffset,
              height: NAVBAR_HEIGHT,
            }}
          >
            <div className="flex h-full w-full items-center gap-2">
              <HeaderCrumbs />
              <div className="ml-auto flex items-center gap-1.5">
                {isPaidPlan && status !== "past_due" && membershipLabel && (
                  <div className="hidden items-center gap-1.5 rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium xl:flex">
                    <Sparkles className="h-3.5 w-3.5" />
                    {membershipLabel} aktif
                  </div>
                )}
                {showOrganizationCreateCta ? <OrganizationCreateButton nextPath="/osgb" className="hidden xl:inline-flex" /> : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => palette.setOpen(true)}
                  aria-label="Komut paleti"
                  className="h-9 gap-2"
                >
                  <Search className="h-4 w-4" />
                  <span className="hidden text-[12px] text-muted-foreground lg:inline">Ctrl K</span>
                </Button>
                <ThemeMenu />
                <NotificationBell />
                {userMenu}
              </div>
            </div>
          </header>

          <main
            className="relative z-0 min-h-screen min-w-0 w-full flex-1 overflow-y-auto bg-transparent"
            style={{ paddingTop: NAVBAR_HEIGHT }}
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
          <header className="sticky top-0 z-50 border-b border-border bg-card px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="relative flex min-w-0 items-center justify-between gap-1">
              <div className="flex min-w-0 items-center gap-2">
                <SidebarTrigger className="ui-icon-button h-11 w-11 shrink-0 rounded-lg" />
                <div className="min-w-0 truncate text-base font-semibold tracking-normal text-foreground">
                  {pageTitle}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {showOrganizationCreateCta ? <OrganizationCreateButton nextPath="/osgb" compact /> : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11"
                  aria-label="Komut paleti"
                  onClick={() => palette.setOpen(true)}
                >
                  <Search className="h-4 w-4" />
                </Button>
                <ThemeMenu />
                <NotificationBell />
                {userMenu}
              </div>
            </div>
          </header>

          <main className="relative z-0 min-h-dvh min-w-0 w-full max-w-full flex-1 overflow-y-auto bg-transparent pb-24">
            <SubscriptionBanner />
            <div className="relative z-0 w-full min-w-0 p-2 pt-3">
              <div className="app-page-surface relative z-0 min-w-0 max-w-full px-1 py-1">
                {children}
              </div>
            </div>
          </main>
          <MobileBottomNav />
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
