import { useMemo, useState } from "react";
import { ArrowRight, Check, Search, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LandingLayout } from "@/components/marketing/LandingLayout";
import { platformFeatureCatalog, type PlatformFeatureCard } from "@/lib/landingContent";

const categories = ["Tümü", "Yönetim", "Risk", "Saha", "Belgeler", "Çalışan", "Planlama", "AI", "OSGB"] as const;

const accentStyles: Record<PlatformFeatureCard["accent"], string> = {
  cyan: "bg-secondary text-primary",
  blue: "bg-secondary text-primary",
  violet: "bg-secondary text-primary",
  emerald: "bg-secondary text-primary",
  amber: "bg-secondary text-primary",
  rose: "bg-secondary text-primary",
};

export default function LandingFeatures() {
  const navigate = useNavigate();
  const [activeCategory, setActiveCategory] = useState<(typeof categories)[number]>("Tümü");
  const [searchQuery, setSearchQuery] = useState("");

  const visibleFeatures = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return platformFeatureCatalog.filter((feature) => {
      const matchesCategory = activeCategory === "Tümü" || feature.category === activeCategory;
      const matchesSearch = !normalizedQuery || `${feature.title} ${feature.description} ${feature.category}`.toLocaleLowerCase("tr-TR").includes(normalizedQuery);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, searchQuery]);

  return (
    <LandingLayout
      eyebrow="Kapsamlı İSG çözümü"
      title="Platformda neler yapabilirsiniz?"
      description="İSGVizyon'daki operasyon, belge, analiz ve OSGB araçlarını keşfedin. Her özellik gerçek bir iş akışını daha hızlı ve izlenebilir hale getirir."
    >
      <section className="isgvizyon-feature-catalog overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-[var(--ui-shadow)]">
        <div className="border-b border-border bg-secondary p-4 md:p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                Tüm özellikler
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{platformFeatureCatalog.length} ayrı araç ve iş akışı tek platformda.</p>
            </div>

            <label className="relative block w-full xl:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Özelliklerde ara..."
                className="h-10 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring/30"
              />
            </label>
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                className={[
                  "h-8 shrink-0 rounded-md border px-3 text-xs font-semibold transition",
                  activeCategory === category
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary",
                ].join(" ")}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {visibleFeatures.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.title}
              className="isgvizyon-feature-card group relative flex min-h-[218px] flex-col overflow-hidden bg-card p-5 text-foreground transition duration-200 hover:bg-secondary"
            >
              <div className="flex items-start justify-between gap-3">
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${accentStyles[card.accent]}`}>
                  <Icon className="h-[18px] w-[18px]" />
                </div>
                {card.badge ? (
                  <Badge className="rounded-md border border-border bg-secondary px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-foreground">
                    {card.badge}
                  </Badge>
                ) : null}
              </div>
              <p className="isgvizyon-feature-category mt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">{card.category}</p>
              <h2 className="isgvizyon-feature-title mt-1.5 text-base font-semibold leading-6 text-foreground">{card.title}</h2>
              <p className="isgvizyon-feature-description mt-2 flex-1 text-xs font-medium leading-5 text-muted-foreground">{card.description}</p>
              <button
                type="button"
                onClick={() => navigate("/auth")}
                className="isgvizyon-feature-action mt-4 inline-flex w-fit items-center gap-1.5 text-[11px] font-semibold text-primary transition hover:opacity-80"
              >
                Platformda kullan
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </article>
          );
        })}
        </div>

        {visibleFeatures.length === 0 ? (
          <div className="border-t border-border px-5 py-14 text-center">
            <Search className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm font-semibold text-foreground">Aramanızla eşleşen özellik bulunamadı.</p>
            <button type="button" onClick={() => { setSearchQuery(""); setActiveCategory("Tümü"); }} className="mt-2 text-xs font-semibold text-primary hover:underline">
              Filtreleri temizle
            </button>
          </div>
        ) : null}
      </section>

      <section className="grid gap-4 rounded-2xl border border-border bg-card p-5 text-foreground shadow-sm md:grid-cols-[1fr_auto] md:items-center md:p-7">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Check className="h-4 w-4" />
            İhtiyacınıza göre ölçeklenen yapı
          </div>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-foreground">Doğru paketi seçin, ihtiyacınız olan araçlarla başlayın.</h2>
          <p className="mt-2 max-w-3xl text-sm font-medium leading-6 text-muted-foreground">Ücretsiz, Premium ve OSGB paketlerini özellik ve kullanım limitleriyle yan yana karşılaştırın.</p>
        </div>
        <Button onClick={() => navigate("/landing/pricing")} className="h-11 rounded-lg px-5 font-semibold">
          Paketleri karşılaştır
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </section>
    </LandingLayout>
  );
}
