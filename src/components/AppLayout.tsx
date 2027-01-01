import { breadcrumbsForPath } from "@/lib/appBreadcrumbs";
import { ThemeMenu } from "@/components/ThemeMenu";
import { AppSidebar } from "@/components/AppSidebar";
import { activeMenuItem, flattenMenu, normalizeMenuText, useAppNavigation, type MenuGroup } from "@/hooks/useAppNavigation";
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
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Building2, ChevronRight, ClipboardCheck, LayoutDashboard, LogOut, Menu, Plus, Search, Settings, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";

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

function MobileNavigation({ groups }: { groups: MenuGroup[] }) {
  const { isMobile, openMobile, setOpenMobile } = useSidebar();
  const { pathname } = useLocation();
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!isMobile) return;
    const view = window.visualViewport;
    const update = () => {
      const focused = document.activeElement?.matches("main input,main textarea,main [contenteditable=true]");
      setEditing(Boolean(focused || (view && view.height < window.innerHeight * 0.75)));
    };
    update();
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    view?.addEventListener("resize", update);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      view?.removeEventListener("resize", update);
    };
  }, [isMobile]);
  if (!isMobile || (editing && !openMobile)) return null;
  const items = flattenMenu(groups).filter(({ item }) =>
    ["/bulk-capa", "/risk-wizard", "/inspections", "/incidents", "/egitim-katilimi"].includes(item.url));
  const link = (url: string, label: string, Icon: typeof Menu) => (
    <Link to={url} aria-current={pathname === url ? "page" : undefined}
      className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-md aria-[current=page]:bg-primary-subtle aria-[current=page]:text-primary focus-visible:ring-2 focus-visible:ring-ring">
      <Icon className="size-[20px]" />{label}
    </Link>
  );
  return (
    <nav aria-label="Mobil alt navigasyon" className="sticky bottom-0 z-[var(--z-sticky)] grid grid-cols-5 items-center border-t bg-card px-1 pt-1 pb-[max(4px,env(safe-area-inset-bottom))] pl-[max(4px,env(safe-area-inset-left))] pr-[max(4px,env(safe-area-inset-right))] text-center text-[11px] font-medium leading-tight text-muted-foreground [overflow-wrap:anywhere] md:hidden">
      {link("/dashboard", "Panel", LayoutDashboard)}
      {link("/companies", "Firmalar", Building2)}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-md text-primary focus-visible:ring-2 focus-visible:ring-ring">
            <span className="grid size-[32px] place-items-center rounded-md bg-primary text-primary-foreground"><Plus className="size-5" /></span>
            Hızlı işlemler
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" className="z-[var(--z-dropdown)] max-h-[var(--radix-dropdown-menu-content-available-height)] w-[min(18rem,92vw)] overflow-y-auto">
          {items.map(({ item }) => <DropdownMenuItem key={item.url} asChild>
            <Link to={item.url}><item.icon className="mr-2 size-4 shrink-0" />{item.title}</Link>
          </DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
      {link("/capa", "DÖF", ClipboardCheck)}
      <button type="button" data-sidebar="mobile-trigger" aria-expanded={openMobile} onClick={() => setOpenMobile(true)}
        className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-md focus-visible:ring-2 focus-visible:ring-ring">
        <Menu className="size-5" />Menü
      </button>
    </nav>
  );
}

function AppLayoutShell({ children }: { children: React.ReactNode }) {
  const { user, profile, signOut } = useAuth();
  const { groups, planAccess, canAccessIsgBot } = useAppNavigation();
  const { plan, status, isPaidPlan, canAccessOsgb, loading } = planAccess;
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [palette, setPalette] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const current = activeMenuItem(groups, pathname, search);
  const fallback = routeMeta.find(item => pathname === item.match || pathname.startsWith(item.match + "/"));
  const osgbPath = pathname === "/osgb" || pathname === "/osgb/" ? breadcrumbsForPath(pathname, search) : [];
  const title = osgbPath.length === 3 ? osgbPath[2].label : pathname === "/dashboard" ? "Ana Panel" : current?.item.title ?? fallback?.label ?? "Operasyon Merkezi";
  const section = osgbPath.length === 3 ? osgbPath[1].label : current?.group ?? fallback?.section ?? "İSG Vizyon";
  const name = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Kullanıcı";
  const membership = isPaidPlan && status !== "past_due" ? (plan === "osgb" ? "OSGB" : "Premium") : null;
  const showCreate = !loading && !profile?.organization_id && canAccessOsgb;
  const openSearch = () => {
    returnFocus.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement : searchButton.current;
    setPalette(true);
  };
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" || event.altKey ||
        event.defaultPrevented || event.isComposing || document.querySelector('[role="dialog"],[role="menu"]')) return;
      event.preventDefault();
      openSearch();
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  useEffect(() => { setPalette(false); }, [pathname, search]);

  const pages: MenuGroup = {
    label: "Sayfalar", icon: Building2, items: [
      { title: "Firmalar", url: "/companies", icon: Building2 },
      { title: "Çalışanlar", url: "/employees", icon: User },
      { title: "Bildirimler", url: "/notifications", icon: Menu },
      { title: "Abonelik", url: "/settings?tab=billing", icon: Settings },
    ],
  };
  const destinations = new Set<string>();
  const commands = [...groups, pages].map(group => ({
    ...group,
    items: flattenMenu([group]).map(entry => entry.item).filter(item => {
      if (destinations.has(item.url)) return false;
      destinations.add(item.url);
      return true;
    }),
  }));

  return (
    <>
      <AppSidebar key={user?.id + ":" + profile?.organization_id} groups={groups} onSearch={openSearch} />
      <div className="flex min-h-dvh min-w-0 flex-1 flex-col bg-background">
        <header className="sticky top-0 z-[var(--z-header)] flex min-h-[60px] min-w-0 flex-wrap items-center gap-1 border-b bg-card px-2 py-2 pt-[max(8px,env(safe-area-inset-top))] max-md:pl-[max(8px,env(safe-area-inset-left))] max-md:pr-[max(8px,env(safe-area-inset-right))] md:gap-3 md:px-4 lg:px-6">
          <SidebarTrigger className="size-[36px] shrink-0 max-md:size-[44px]" title="Menüyü aç veya kapat" />
          <nav aria-label="Sayfa yolu" className="min-w-0 flex-1 leading-tight">
            <span className="hidden items-center gap-1 text-xs text-muted-foreground md:flex">
              <Link to="/dashboard" className="shrink-0 hover:text-primary">Panel</Link>
              <ChevronRight className="size-3 shrink-0" />
              <span className="truncate">{section}</span>
            </span>
            <span className="block truncate text-sm font-semibold md:text-base" aria-current="page" title={title}>{title}</span>
          </nav>
          <div className="flex shrink-0 items-center gap-0.5 md:gap-1">
            <Button ref={searchButton} variant="ghost" size="icon" aria-label="Modül ve sayfa ara" title="Modül ve sayfa ara"
              className="size-[36px] max-md:size-[44px] lg:w-auto lg:border lg:bg-background lg:px-3 lg:text-muted-foreground" onClick={openSearch}>
              <Search className="size-4" />
              <span className="hidden text-xs lg:inline">Ara</span>
              <kbd className="hidden rounded border bg-card px-1 text-xs font-normal xl:inline">Ctrl K</kbd>
            </Button>
            {showCreate && <OrganizationCreateButton nextPath="/osgb" compact className="max-sm:hidden" />}
            <ThemeMenu />
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" aria-label="Hesap menüsü" title={name} className="size-[36px] p-0 max-md:size-[44px] xl:w-auto xl:px-2">
                  <Avatar className="size-[32px]">
                    <AvatarImage src={user?.user_metadata?.avatar_url} alt="" />
                    <AvatarFallback className="bg-primary-subtle text-xs text-primary">
                      {name.slice(0, 2).toLocaleUpperCase("tr-TR")}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden max-w-36 truncate xl:inline">{name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="z-[var(--z-dropdown)] max-h-[var(--radix-dropdown-menu-content-available-height)] w-[min(18rem,92vw)] overflow-y-auto" align="end">
                <DropdownMenuLabel className="font-normal">
                  <p className="break-words font-semibold">{name}</p>
                  <p className="break-all text-xs text-muted-foreground">{user?.email}</p>
                  {membership && <p className="mt-1 text-xs text-primary">{membership} aktif</p>}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/profile")}><User className="mr-2 size-4" />Profil</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate("/settings")}><Settings className="mr-2 size-4" />Ayarlar</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate(canAccessIsgBot ? "/settings?tab=billing" : "/settings?tab=billing&upgrade=1")}><ClipboardCheck className="mr-2 size-4" />Abonelik</DropdownMenuItem>
                {showCreate && <div className="sm:hidden"><OrganizationCreateButton nextPath="/osgb" className="h-auto w-full whitespace-normal" /></div>}
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={async () => {
                  await signOut();
                  navigate("/auth");
                }}><LogOut className="mr-2 size-4" />Çıkış Yap</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="relative z-0 min-w-0 flex-1">
          <SubscriptionBanner />
          <div className="mx-auto w-full min-w-0 max-w-[1680px] p-3 md:p-4 lg:p-6">
            <div className="app-page-surface min-w-0 max-w-full">{children}</div>
          </div>
        </main>
        <MobileNavigation groups={groups} />
      </div>
      <Dialog open={palette} onOpenChange={setPalette}>
        <DialogContent aria-describedby={undefined} returnFocusRef={returnFocus} overlayClassName="z-[var(--z-modal)] !bg-black/45"
          className="z-[var(--z-modal)] w-[min(34rem,94vw)] gap-0 overflow-hidden p-0 shadow-[var(--shadow-overlay)] sm:p-0">
          <DialogTitle className="sr-only">Modül ve sayfa ara</DialogTitle>
          <Command label="Modül ve sayfa ara" loop filter={(value, query, keywords) =>
            normalizeMenuText([value, ...(keywords ?? [])].join(" ")).includes(normalizeMenuText(query)) ? 1 : 0}>
            <CommandInput aria-label="Modül ve sayfa ara" placeholder="Modül ve sayfa ara" className="h-14 pr-12" />
            <CommandList className="max-h-[min(55dvh,420px)]">
              <CommandEmpty>Sonuç bulunamadı.</CommandEmpty>
              {commands.map(group => <CommandGroup key={group.label} heading={group.label}>
                {group.items.map(item => <CommandItem key={item.url} value={item.url} keywords={[item.title, group.label]}
                  onSelect={() => { setPalette(false); navigate(item.url); }} className="gap-3 py-3">
                  <item.icon className="size-4 shrink-0" /><span className="min-w-0 break-words">{item.title}</span>
                </CommandItem>)}
              </CommandGroup>)}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  return <SidebarProvider><AppLayoutShell>{children}</AppLayoutShell></SidebarProvider>;
}
