import { Menu, MessageCircle, Rocket, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type LandingLayoutProps = {
  eyebrow?: string;
  title?: string;
  description?: string;
  children: React.ReactNode;
  showHero?: boolean;
  showClosingCta?: boolean;
};

export function LandingLayout({
  eyebrow,
  title,
  description,
  children,
  showHero = true,
  showClosingCta = true,
}: LandingLayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activePath = useMemo(() => location.pathname, [location.pathname]);
  const navLinks = useMemo(
    () => [
      { label: "Özellikler", path: "/landing/features" },
      { label: "Entegrasyonlar", path: "/landing/integrations" },
      { label: "Fiyatlar", path: "/landing/pricing" },
      { label: "Referanslar", path: "/landing/references" },
      { label: "Araçlar", path: "/landing/flow" },
      { label: "Kurumsal", path: "/landing/trust" },
    ],
    [],
  );

  return (
    <div className="ii-public isgvizyon-landing-dark min-h-screen max-w-full bg-background font-['Inter',sans-serif] text-foreground">
      <div className="relative overflow-hidden bg-sidebar text-[hsl(var(--sidebar-foreground))]">
        <div className="relative mx-auto flex h-auto min-h-11 max-w-[1440px] flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 py-2 text-xs font-medium sm:justify-between lg:px-10">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[11px] font-semibold text-primary-foreground">
              <Rocket className="h-3 w-3" />
              İSGVizyon ile tanış
            </span>
            <span className="hidden font-medium text-[hsl(var(--sidebar-foreground))] md:inline">İSG süreçlerini tek panelden yönetin</span>
          </div>
          <p className="hidden max-w-xl text-center font-medium text-[hsl(var(--sidebar-muted))] lg:block">
            İSG firmaları, OSGB'ler ve iş güvenliği uzmanları için dijital yönetim platformu
          </p>
          <button
            type="button"
            onClick={() => navigate("/auth")}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Demo Talep Et
          </button>
        </div>
      </div>

      <header className="isgvizyon-marketing-header sticky top-0 z-50 border-b border-border bg-card">
        <div className="mx-auto grid min-h-[72px] max-w-[1320px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 sm:px-8 lg:grid-cols-[210px_minmax(0,1fr)_auto] lg:px-10">
          <button
            type="button"
            onClick={() => navigate("/landing")}
            aria-label="İSGVizyon landing sayfasına git"
            className="flex min-w-0 shrink-0 items-center text-left"
          >
            <span className="leading-tight">
              <span className="isgvizyon-brand-word block whitespace-nowrap text-[22px] font-black tracking-[-0.055em] sm:text-[26px]">İSGVizyon</span>
            </span>
          </button>

          <nav className="hidden min-w-0 items-center justify-center gap-6 lg:flex" aria-label="Landing navigasyon">
            {navLinks.map((link) => {
              const isActive = activePath === link.path;
              return (
                <Link
                  key={`${link.path}-${link.label}`}
                  to={link.path}
                  className={[
                    "isgvizyon-marketing-nav-item group relative inline-flex h-[72px] items-center gap-1.5 px-0 text-sm font-semibold transition-all",
                    "outline-none focus-visible:ring-2 focus-visible:ring-blue-400/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white",
                    isActive
                      ? "!text-foreground after:absolute after:bottom-0 after:left-0 after:h-[3px] after:w-full after:rounded-full after:bg-primary"
                      : "!text-muted-foreground hover:!text-foreground",
                  ].join(" ")}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex min-w-0 items-center justify-end gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="text-foreground hover:bg-secondary lg:hidden"
              onClick={() => setMobileMenuOpen((current) => !current)}
              aria-label={mobileMenuOpen ? "Mobil menüyü kapat" : "Mobil menüyü aç"}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>

            <Button
              variant="outline"
              className="isgvizyon-login-button hidden h-9 min-w-[122px] rounded-lg border border-border px-4 text-sm font-medium sm:inline-flex"
              onClick={() => navigate("/auth")}
            >
              Giriş Yap
            </Button>

            <Button
              className="h-9 min-w-0 rounded-lg px-4 text-sm font-medium sm:min-w-[132px] sm:px-5"
              onClick={() => navigate("/auth")}
            >
              Ücretsiz Dene
            </Button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div className="border-t border-border bg-card p-4 shadow-[var(--ui-shadow)] lg:hidden">
            <div className="grid gap-2">
              {navLinks.map((link) => {
                const isActive = activePath === link.path;
                return (
                  <Link
                    key={`${link.path}-${link.label}-mobile`}
                    to={link.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={[
                      "rounded-2xl border px-4 py-3 text-left text-sm font-bold transition-all",
                      isActive
                        ? "border-primary bg-secondary text-foreground"
                        : "border-border bg-card text-foreground hover:bg-secondary",
                    ].join(" ")}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </header>

      <div className="mx-auto flex min-h-screen max-w-[1440px] flex-col bg-background px-5 py-10 sm:px-8 lg:px-10">
        <main className="flex flex-1 flex-col gap-10">
          {showHero && (eyebrow || title || description) ? (
            <section className="isgvizyon-marketing-hero relative overflow-hidden rounded-xl border border-border bg-sidebar p-7 shadow-[var(--ui-shadow)] md:p-10">
              {eyebrow ? (
                <Badge className="relative z-10 rounded-full border border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-hover))] px-4 py-2 text-[hsl(var(--sidebar-foreground))]">
                  {eyebrow}
                </Badge>
              ) : null}

              {title ? (
                <h1 className="isgvizyon-marketing-hero-title relative z-10 mt-6 max-w-4xl text-[2.4rem] font-semibold leading-[1.1] tracking-[-0.03em] text-[hsl(var(--sidebar-foreground))] sm:text-[3.4rem]">
                  {title}
                </h1>
              ) : null}

              {description ? (
                <p className="isgvizyon-marketing-hero-description relative z-10 mt-4 max-w-3xl text-sm leading-8 text-[hsl(var(--sidebar-muted))] sm:text-base">
                  {description}
                </p>
              ) : null}

              <div className="relative z-10 mt-6 flex flex-wrap gap-3">
                <Button
                  className="bg-primary text-primary-foreground hover:brightness-110"
                  onClick={() => navigate("/auth")}
                >
                  Panele Git
                </Button>
                <Button
                  variant="outline"
                  className="border-[hsl(var(--sidebar-border))] bg-transparent text-[hsl(var(--sidebar-foreground))] hover:bg-[hsl(var(--sidebar-hover))]"
                  onClick={() => navigate("/landing/pricing")}
                >
                  Fiyatları İncele
                </Button>
              </div>
            </section>
          ) : null}

          {children}

          {showClosingCta ? (
            <section className="relative overflow-hidden rounded-xl border border-border bg-card p-6 text-foreground shadow-[var(--ui-shadow)] md:p-8">
              <div className="pointer-events-none absolute inset-0 opacity-45 [background:radial-gradient(circle_at_20%_20%,rgba(14,165,233,0.08),transparent_45%),radial-gradient(circle_at_85%_50%,rgba(37,99,235,0.08),transparent_45%)]" />

              <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    İSG süreçlerini daha görünür, daha ölçülebilir ve daha yönetilebilir hale getirin.
                  </p>
                  <p className="mt-2 text-sm font-medium leading-7 text-muted-foreground">
                    Mevcut panel ve giriş akışınızı bozmadan, yapay zeka destekli operasyon yaklaşımını doğrudan ürün üzerinden deneyimleyin.
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button
                    className="bg-primary text-primary-foreground hover:brightness-110"
                    onClick={() => navigate("/auth")}
                  >
                    Panele Git
                  </Button>

                  <Button
                    variant="outline"
                    className="border-border bg-card text-foreground hover:bg-secondary"
                    onClick={() => navigate("/landing/product")}
                  >
                    Ürünü İncele
                  </Button>
                </div>
              </div>
            </section>
          ) : null}
        </main>
      </div>
    </div>
  );
}
