import { Link2, Puzzle, ShieldCheck, Workflow } from "lucide-react";
import { LandingLayout } from "@/components/marketing/LandingLayout";

const integrationCards = [
  {
    title: "İSG-KATİP senkronizasyonu",
    description: "Yetkili oturumunuzdaki firma, sözleşme ve atama verilerini İSGVizyon paneline kontrollü şekilde aktarın.",
    icon: Link2,
  },
  {
    title: "İSG Bot tarayıcı eklentisi",
    description: "Chrome eklentisi ile İSG-KATİP ekranlarındaki kayıtları azaltılmış manuel girişle panele taşıyın.",
    icon: Puzzle,
  },
  {
    title: "Firma portalı",
    description: "Hizmet verdiğiniz firmalara yetki verin; evrak, ziyaret ve bildirim akışını ortak çalışma alanında toplayın.",
    icon: ShieldCheck,
  },
  {
    title: "Belge ve rapor çıktıları",
    description: "Denetim, DÖF, kurul ve yıllık plan kayıtlarını PDF, Word ve Excel çıktılarıyla mevcut iş akışınıza bağlayın.",
    icon: Workflow,
  },
];

export default function LandingIntegrations() {
  return (
    <LandingLayout
      eyebrow="Entegrasyonlar"
      title="İSG operasyonunu mevcut sistemlerinizle birlikte yürütün"
      description="İSGVizyon; İSG-KATİP, firma portalı, tarayıcı eklentisi ve belge çıktılarıyla saha ile ofis arasındaki veri kopukluğunu azaltır."
    >
      <section className="grid gap-4 text-slate-950 md:grid-cols-2">
        {integrationCards.map((card) => {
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
