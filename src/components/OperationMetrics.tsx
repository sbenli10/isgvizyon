import { Link } from "react-router-dom";
import { type LucideIcon } from "lucide-react";
import { KpiCard } from "@/components/ui/industrial";
import { Skeleton } from "@/components/ui/state";
import { cn } from "@/lib/utils";

type Metric = {
  title: string;
  value: number | null;
  icon: LucideIcon;
  to: string;
  subtitle?: string;
  tone?: "danger" | "warning";
};

export function OperationMetrics({ items, loading }: { items: Metric[]; loading: boolean }) {
  return (
    <div className="min-w-0 [container-type:inline-size]" aria-busy={loading}>
      <div className="operation-metrics grid gap-3">
        {items.map(({ title, icon, value, to, subtitle, tone }) => (
        <Link key={title} to={to} className="min-w-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          {loading ? <Skeleton className="h-24" /> :
            <KpiCard title={title} icon={icon} value={value === null ? "—" : value.toLocaleString("tr-TR")}
              subtitle={value === null ? "Veri alınamadı" : subtitle}
              className={cn("h-full border-l-[3px] hover:border-primary", value && tone === "danger" && "border-l-destructive", value && tone === "warning" && "border-l-warning")} />}
        </Link>
        ))}
      </div>
    </div>
  );
}

export function ScopeNotice({ companies, employees }: { companies: number | null; employees: number | null }) {
  if (companies !== 0 || !employees) return null;
  return <p role="status" className="rounded-md border border-warning/30 bg-warning-subtle p-3 text-sm text-warning">
    Firma sayısı sıfır, ancak çalışan kaydı var. Firma ve çalışan listelerinin kapsamları farklı olabilir.
  </p>;
}
