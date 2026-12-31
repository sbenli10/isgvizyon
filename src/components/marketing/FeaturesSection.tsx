import { CheckCircle2 } from "lucide-react";
import { LandingSectionHeading } from "@/components/marketing/LandingSectionHeading";
import { landingFeatureGroups } from "@/lib/landingContent";

export function FeaturesSection() {
  return (
    <section className="space-y-10" id="features">
      <LandingSectionHeading
        eyebrow="Özellikler"
        title="Dağınık liste değil, operasyon akışına göre gruplanmış modüller"
        description="İSGVizyon özelliklerini gerçek kullanım alanlarına göre gruplayarak daha hızlı karar vermenizi sağlar."
      />

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        {landingFeatureGroups.map((group) => {
          const Icon = group.icon;
          return (
            <article key={group.title} className="rounded-xl border border-border bg-card p-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-secondary text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-foreground">{group.title}</h3>
              <div className="mt-4 space-y-2">
                {group.items.map((item) => (
                  <div key={item} className="flex items-start gap-3">
                    <CheckCircle2 className="mt-1 h-4 w-4 text-primary" />
                    <span className="text-sm leading-6 text-muted-foreground">{item}</span>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
