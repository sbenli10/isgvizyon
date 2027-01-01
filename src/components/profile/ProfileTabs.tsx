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
    <nav aria-label="Profil sekmeleri" className="min-w-0">
      <select aria-label="Profil sekmesi" value={activeTab} onChange={event => onChange(event.target.value as ProfileTab)}
        className="min-h-11 w-full rounded-md border bg-card px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring xl:hidden">
        {tabs.map(tab => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
      </select>
      <div className="hidden space-y-1 rounded-lg border bg-card p-2 xl:block">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-current={id === activeTab ? "page" : undefined} onClick={() => onChange(id)}
            className={cn("flex min-h-10 w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring",
              id === activeTab ? "bg-primary-subtle text-primary" : "hover:bg-accent")}>
            <Icon className="size-4 shrink-0" />{label}
          </button>
        ))}
      </div>
    </nav>
  );
}
