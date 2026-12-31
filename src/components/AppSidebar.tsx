import React, { useEffect, useState } from "react";
import { Settings, ShieldCheck, LogOut, ChevronDown, Search, PanelLeftClose, PanelLeftOpen, Star, Clock, X } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { activeMenuItem, flattenMenu, normalizeMenuText, type MenuItem, type MenuGroup } from "@/hooks/useAppNavigation";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";

const SIDEBAR_SECTIONS_STORAGE_KEY = "isgvizyon-sidebar-sections";
const SIDEBAR_FAVORITES_STORAGE_KEY = "isgvizyon-sidebar-favorites";

const readStoredStringArray = (key: string) => {
  if (typeof window === "undefined") return [];

  try {
    const stored = window.localStorage.getItem(key);
    const parsed = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
};

function PillBadge({ value }: { value: string | number }) {
  return <span className={cn("shrink-0 rounded px-1 py-0.5 text-[11px] font-semibold",
    value === "AI" ? "bg-violet-400/15 text-violet-200" : "bg-sidebar-accent text-sidebar-primary")}>
    {value === "NEW" ? "Yeni" : value}
  </span>;
}

function useStoredMenu(key: string) {
  const [values, setValues] = useState(() => readStoredStringArray(key));
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(values)); } catch { /* Storage is optional. */ }
  }, [key, values]);
  return [values, setValues] as const;
}

const iconButton = "flex size-[36px] shrink-0 items-center justify-center rounded-md text-[hsl(var(--sidebar-muted))] hover:bg-sidebar-accent hover:text-sidebar-foreground max-md:size-[44px]";

export function AppSidebar({ groups, onSearch }: { groups: MenuGroup[]; onSearch: () => void }) {
  const { state, toggleSidebar, isMobile, setOpenMobile, openMobile } = useSidebar();
  const collapsed = !isMobile && state === "collapsed";
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [popover, setPopover] = useState<string | null>(null);
  const [favorites, setFavorites] = useStoredMenu(SIDEBAR_FAVORITES_STORAGE_KEY);
  const [closedGroups, setClosedGroups] = useStoredMenu(SIDEBAR_SECTIONS_STORAGE_KEY);
  const [recent, setRecent] = useState<string[]>([]);
  const current = activeMenuItem(groups, pathname, search)?.item.url;
  const entries = flattenMenu(groups);
  const lookup = (urls: string[]) => urls.map(url => entries.find(({ item }) => item.url === url)?.item)
    .filter((item): item is MenuItem => Boolean(item));
  const normalized = normalizeMenuText(query);

  useEffect(() => {
    const parent = groups.flatMap(group => group.items).find(item => item.url !== current && item.children?.some(child => child.url === current));
    setExpanded(parent ? [parent.url] : []);
    setPopover(null);
  }, [current, groups, isMobile]);
  useEffect(() => {
    if (current) setRecent(prev => [current, ...prev.filter(url => url !== current)].slice(0, 5));
  }, [current]);
  useEffect(() => {
    setQuery("");
    setPopover(null);
    if (isMobile) setOpenMobile(false);
  }, [pathname, search, isMobile, setOpenMobile]);
  useEffect(() => {
    if (collapsed || (isMobile && !openMobile)) setQuery("");
    if (!collapsed) setPopover(null);
  }, [collapsed, openMobile, isMobile]);

  const matches = (text: string) => normalizeMenuText(text).includes(normalized);
  const filtered = groups.map(group => ({
    ...group,
    items: group.items.flatMap(item => {
      if (matches(group.label) || matches(item.title)) return [item];
      const children = item.children?.filter(child => matches(child.title));
      return children?.length ? [{ ...item, children }] : [];
    }),
  })).filter(group => group.items.length);
  const close = () => {
    setPopover(null);
    if (isMobile) setOpenMobile(false);
  };
  const toggle = (values: string[], key: string) => values.includes(key)
    ? values.filter(url => url !== key) : [key, ...values];

  const row = (item: MenuItem, nested = false, shortcut = false, parentUrl?: string): React.ReactNode => {
    const Icon = item.icon;
    const favorite = favorites.includes(item.url);
    const active = current === item.url && item.url !== parentUrl;
    const children = shortcut ? undefined : item.children;
    const hasChildren = !!children?.length;
    const open = Boolean(normalized || expanded.includes(item.url));
    const highlighted = active || (collapsed && children?.some(child => child.url === current));
    const appearance = cn("flex min-h-10 min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-sm font-medium leading-snug hover:bg-sidebar-accent max-md:min-h-[44px]",
      highlighted ? "bg-sidebar-accent text-sidebar-primary shadow-[inset_2px_0_0_hsl(var(--sidebar-primary))]" : "text-sidebar-foreground");
    const icon = <Icon className={cn("size-[18px] shrink-0", !highlighted && "text-[hsl(var(--sidebar-muted))]")} />;
    const name = <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{item.title}</span>;
    if (collapsed && !nested) {
      const trigger = hasChildren ? (
        <PopoverTrigger className={cn(appearance, "w-full justify-center")} aria-label={item.title} aria-current={highlighted ? "page" : undefined}>{icon}</PopoverTrigger>
      ) : (
        <Link to={item.url} onClick={close} aria-label={item.title} aria-current={active ? "page" : undefined}
          className={cn(appearance, "justify-center")}>{icon}</Link>
      );
      const labeled = <Tooltip>
        <TooltipTrigger asChild>{trigger}</TooltipTrigger>
        <TooltipContent side="right" className="z-[var(--z-dropdown)]">{item.title}</TooltipContent>
      </Tooltip>;
      return <div key={item.url}>{hasChildren ? <Popover open={popover === item.url} onOpenChange={value => setPopover(value ? item.url : null)}>
        {labeled}
        <PopoverContent side="right" align="start" className="max-h-[var(--radix-popover-content-available-height)] w-[264px] overflow-y-auto bg-sidebar p-2 text-sidebar-foreground z-[var(--z-dropdown)]">
          {row(item, true, true)}
          {children?.map(child => row(child, true, false, item.url))}
        </PopoverContent>
      </Popover> : labeled}</div>;
    }
    return <div key={item.url}>
      <div className={cn("group/entry flex min-w-0 items-center gap-0.5", active && "bg-sidebar-accent rounded-md")}>
        <Link to={item.url} onClick={close} aria-current={active ? "page" : undefined}
          className={cn(appearance, "flex-1")}>
          {icon}{name}
          {item.badge != null && <PillBadge value={item.badge} />}
        </Link>
        <button type="button" aria-pressed={favorite}
          aria-label={item.title + (favorite ? " favorilerden çıkar" : " favorilere ekle")}
          title={favorite ? "Favorilerden çıkar" : "Favorilere ekle"}
          onClick={() => setFavorites(prev => toggle(prev, item.url).slice(0, 8))}
          className={cn(iconButton, "md:size-7", favorite ? "text-amber-300" : "md:opacity-0 group-hover/entry:opacity-100 group-focus-within/entry:opacity-100")}>
          <Star className={cn("size-4", favorite && "fill-current")} />
        </button>
        {hasChildren && !normalized && <button type="button" className={cn(iconButton, "md:size-7")}
          aria-expanded={open} aria-label={item.title + " alt menüsü"} onClick={() => setExpanded(prev => toggle(prev, item.url))}>
          <ChevronDown className={cn("size-4", !open && "-rotate-90")} />
        </button>}
      </div>
      {open && hasChildren && <div className="ml-3 border-l border-sidebar-border pl-2">
        {children?.map(child => row(child, true, false, item.url))}
      </div>}
    </div>;
  };

  const shortcuts = (label: string, items: MenuItem[], Icon: typeof Star) => items.length > 0 && (
    <SidebarGroup className="gap-0.5 px-0 py-1">
      <div className="flex items-center gap-2 px-2 py-1.5 text-xs font-semibold text-[hsl(var(--sidebar-muted))]">
        <Icon className="size-3.5" />{label}
      </div>
      {items.map(item => row(item, false, true))}
    </SidebarGroup>
  );
  const toggleLabel = isMobile ? "Menüyü kapat" : collapsed ? "Menüyü genişlet" : "Menüyü daralt";

  return (
    <Sidebar collapsible="icon" className="h-dvh border-sidebar-border z-[var(--z-sidebar)]">
      <SidebarHeader className="shrink-0 gap-0 border-b border-sidebar-border p-0">
        <div className={cn("flex min-h-[60px] items-center justify-between gap-2 px-3 py-2", collapsed && "justify-center")}>
          {!collapsed && <Link to="/dashboard" onClick={close} className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-[32px] shrink-0 place-items-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
              <ShieldCheck className="size-[20px]" />
            </span>
            <span className="min-w-0 text-sm font-bold leading-tight">İSG Vizyon
              <span className="block text-[11px] font-medium text-sidebar-primary">Industrial Pro</span>
            </span>
          </Link>}
          <button type="button" onClick={isMobile ? close : toggleSidebar} title={toggleLabel} aria-label={toggleLabel} className={iconButton}>
            {isMobile ? <X className="size-5" /> : collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
        </div>
        {collapsed ? <button type="button" className={cn(iconButton, "mx-auto mb-2")} aria-label="Menüde ara" title="Menüde ara" onClick={onSearch}>
          <Search className="size-5" />
        </button> : <div className="relative mx-3 mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[hsl(var(--sidebar-muted))]" />
          <Input type="search" aria-label="Menüde ara" placeholder="Menüde ara" value={query}
            onChange={event => setQuery(event.target.value)}
            className="h-9 rounded-md border-sidebar-border bg-sidebar-accent pl-9 shadow-none max-md:h-[44px]" />
        </div>}
      </SidebarHeader>
      <SidebarContent role="navigation" aria-label="Ana navigasyon" className="gap-1 overscroll-contain px-2 py-2 [scrollbar-width:thin]">
        {!collapsed && !normalized && <>
          {shortcuts("Sık Kullanılanlar", lookup(favorites), Star)}
          {shortcuts("Son kullanılanlar", lookup(recent.filter(url => url !== current && !favorites.includes(url))), Clock)}
        </>}
        {filtered.map(group => {
          const closed = !collapsed && !normalized && closedGroups.includes(group.label);
          return <SidebarGroup key={group.label} className="gap-0.5 p-0">
            {collapsed ? <div className="mx-2 my-1 border-t border-sidebar-border" /> : (
              <button type="button" disabled={!!normalized} onClick={() => setClosedGroups(prev => toggle(prev, group.label))}
                aria-expanded={!closed}
                className="flex min-h-8 items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs font-semibold text-[hsl(var(--sidebar-muted))] hover:bg-sidebar-accent max-md:min-h-[44px]">
                {group.label}
                {!normalized && <ChevronDown className={cn("size-4 shrink-0", closed && "-rotate-90")} />}
              </button>
            )}
            {!closed && group.items.map(item => row(item))}
          </SidebarGroup>;
        })}
        {!filtered.length && <p className="p-3 text-sm">Sonuç bulunamadı.</p>}
      </SidebarContent>
      <SidebarFooter className={cn("shrink-0 flex-row items-center justify-between border-t border-sidebar-border", collapsed && "flex-col")}>
        <Link to="/settings" onClick={close} className={iconButton} title="Ayarlar" aria-label="Ayarlar"><Settings className="size-4" /></Link>
        <button type="button" className={iconButton} title="Çıkış yap" aria-label="Çıkış yap" onClick={async () => {
          close();
          await signOut();
          navigate("/auth");
        }}><LogOut className="size-4" /></button>
      </SidebarFooter>
    </Sidebar>
  );
}
