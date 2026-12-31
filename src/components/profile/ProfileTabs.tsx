import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type ProfileTab =
  | "overview"
  | "companies"
  | "employees"
  | "trainings"
  | "documents"
  | "follow"
  | "archive"
  | "risks"
  | "reports"
  | "visits"
  | "subscription"
  | "settings";

export type ProfileTabConfig = {
  id: ProfileTab;
  label: string;
  icon: LucideIcon;
};

type ProfileTabsProps = {
  tabs: ProfileTabConfig[];
  activeTab: ProfileTab;
  onChange: (tab: ProfileTab) => void;
};

export function ProfileTabs({ tabs, activeTab, onChange }: ProfileTabsProps) {
  return (
    <div className="overflow-x-auto rounded-[26px] border border-white/10 bg-slate-950/55 p-2 shadow-2xl shadow-black/15 backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex min-w-max gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-2xl border px-3.5 text-sm font-black transition-colors duration-fast",
                active
                  ? "ui-action border-primary bg-primary text-primary-foreground shadow-[var(--shadow-sm)]"
                  : "border-border bg-surface-subtle text-foreground hover:border-primary hover:bg-primary-subtle",
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
