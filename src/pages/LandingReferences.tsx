import { LandingLayout } from "@/components/marketing/LandingLayout";
import { trustCards, trustMetrics, trustUseCases } from "@/lib/landingContent";

export default function LandingReferences() {
  return (
    <LandingLayout
      eyebrow="Referanslar"
      title="Farklı İSG ekiplerinin ortak ihtiyacı: tek ve izlenebilir operasyon"
      description="İSGVizyon; OSGB, saha ekipleri ve çok lokasyonlu işletmelerin denetim, risk ve evrak süreçlerini aynı kayıt düzeninde toplar."
    >
      <section className="grid gap-4 text-slate-950 md:grid-cols-3">
        {trustMetrics.map((metric) => (
          <article key={metric.label} className="rounded-[28px] border border-slate-200 bg-white p-6 text-slate-950 shadow-sm">
            <p className="text-3xl font-black text-slate-950">{metric.value}</p>
            <p className="mt-2 text-sm font-semibold text-slate-700">{metric.label}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-4 text-slate-950 md:grid-cols-2">
        {trustUseCases.map((item) => (
          <article key={item} className="rounded-[28px] border border-slate-200 bg-white p-6 text-slate-950 shadow-sm">
            <h2 className="text-xl font-black text-slate-950">{item}</h2>
            <p className="mt-3 text-sm font-medium leading-7 text-slate-950">
              Bu ekipler denetim, risk, kurul ve evrak süreçlerini İSGVizyon üzerinde aynı kayıt düzeniyle yürütür.
            </p>
          </article>
        ))}
      </section>

      <section className="grid gap-4 text-slate-950 md:grid-cols-2">
        {trustCards.map((card) => {
          const Icon = card.icon;
          return (
            <article key={card.title} className="rounded-[28px] border border-slate-200 bg-white p-6 text-slate-950 shadow-sm">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-950">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-xl font-black text-slate-950">{card.title}</h2>
              <p className="mt-3 text-sm font-medium leading-7 text-slate-950">{card.description}</p>
            </article>
          );
        })}
      </section>
    </LandingLayout>
  );
}
