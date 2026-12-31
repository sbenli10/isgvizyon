import { Building2, ClipboardList, LayoutDashboard, Menu, Plus } from "lucide-react";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

function NavBtn({
  label,
  icon: Icon,
  active,
  onClick,
}: {
  label: string;
  icon: typeof Menu;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-11 flex-col items-center justify-center gap-0.5 text-[11px]",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      <Icon className="h-5 w-5" />
      {label}
    </button>
  );
}

export function MobileBottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setOpenMobile } = useSidebar();
  const [quickOpen, setQuickOpen] = useState(false);
  const path = location.pathname;

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-card px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 md:hidden"
        aria-label="Mobil gezinme"
      >
        <NavBtn label="Panel" icon={LayoutDashboard} active={path === "/" || path === "/dashboard"} onClick={() => navigate("/dashboard")} />
        <NavBtn label="Firmalar" icon={Building2} active={path.startsWith("/companies")} onClick={() => navigate("/companies")} />
        <button type="button" className="flex flex-col items-center" onClick={() => setQuickOpen(true)} aria-label="Hızlı işlem">
          <span className="-mt-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[var(--ui-shadow)]">
            <Plus className="h-5 w-5" />
          </span>
          <span className="text-[11px] text-muted-foreground">Yeni</span>
        </button>
        <NavBtn label="DÖF" icon={ClipboardList} active={path.startsWith("/capa")} onClick={() => navigate("/capa")} />
        <NavBtn label="Menü" icon={Menu} active={false} onClick={() => setOpenMobile(true)} />
      </nav>

      <Sheet open={quickOpen} onOpenChange={setQuickOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>Hızlı işlem</SheetTitle>
          </SheetHeader>
          <p className="mb-3 text-sm text-muted-foreground">Sahada yeni kayıt açmak için kısayol.</p>
          <div className="grid gap-2">
            <Button variant="outline" onClick={() => { navigate("/capa"); setQuickOpen(false); }}>DÖF kaydı aç</Button>
            <Button variant="outline" onClick={() => { navigate("/risk-wizard"); setQuickOpen(false); }}>Risk değerlendirmesi</Button>
            <Button variant="outline" onClick={() => { navigate("/dashboard?visit=1"); setQuickOpen(false); }}>Bugünün ziyaretleri</Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
