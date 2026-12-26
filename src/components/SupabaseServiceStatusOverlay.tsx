import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  clearSupabaseIncident,
  getSupabaseIncident,
  subscribeSupabaseIncident,
  type SupabaseServiceIncident,
} from "@/lib/supabaseServiceHealth";

const USER_FACING_INCIDENT = {
  title: "Veri servisine şu anda ulaşılamıyor",
  description:
    "Kayıtlar, oturum bilgileri veya rapor ekranları geçici olarak açılamıyor. Bu durum genellikle kısa süre içinde düzelir.",
  action: "Birkaç dakika sonra yeniden deneyin. Sorun devam ederse destek ekibine bildirin.",
};

export function SupabaseServiceStatusOverlay() {
  const [incident, setIncident] = useState<SupabaseServiceIncident>(getSupabaseIncident());

  useEffect(() => {
    return subscribeSupabaseIncident(setIncident);
  }, []);

  if (!incident.unavailable) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 top-0 z-[120] border-b border-amber-400/30 bg-slate-950/95 px-4 py-3 text-slate-100 shadow-lg backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-300" />
            {USER_FACING_INCIDENT.title}
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-300">{USER_FACING_INCIDENT.description}</p>
          <p className="mt-1 text-xs text-amber-200">
            {incident.statusCode ? `Hata kodu: ${incident.statusCode}` : "Bağlantı geçici olarak kullanılamıyor"}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" className="min-h-11 gap-2" onClick={() => window.location.reload()}>
            <RefreshCcw className="h-4 w-4" />
            Yeniden dene
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="min-h-11 border-slate-700 text-slate-200 hover:bg-slate-900"
            onClick={() => clearSupabaseIncident()}
          >
            Kapat
          </Button>
        </div>
      </div>
    </div>
  );
}
