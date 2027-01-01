import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type ProfileMetricCardProps = {
  title: string;
  value: string | number;
  description: string;
  icon: LucideIcon;
  tone: string;
};

export function ProfileMetricCard({ title, value, description, icon: Icon, tone }: ProfileMetricCardProps) {
  return (
    <div
      className={cn(
        "group rounded-lg border p-5 text-foreground shadow-[var(--shadow-sm)] transition-transform duration-normal hover:-translate-y-0.5",
        tone,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 break-words">
          <p className="ui-number font-bold">{value}</p>
          <p className="mt-2 text-sm font-bold">{title}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
        </div>
        <div className="rounded-2xl bg-primary-subtle p-3 text-primary ring-1 ring-border">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
