import { MoreHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export function InitialsAvatar({ name, size = 32 }: { name: string; size?: number }) {
  const text = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-foreground"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {text || "?"}
    </span>
  );
}

export function StatusTabs({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: Array<{ id: string; label: string; count?: number }>;
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  return (
    <div className="flex max-w-full min-w-0 gap-1 overflow-x-auto pb-1" role="tablist" aria-label={label}>
      {tabs.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm transition",
              active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
            {typeof tab.count === "number" ? (
              <span className={cn("rounded px-1.5 text-[12px] tabular-nums", active ? "bg-primary-foreground/15" : "bg-secondary")}>
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mb-3 flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

export function Stepper({
  steps,
  current,
  onStep,
}: {
  steps: string[];
  current: number;
  onStep?: (step: number) => void;
}) {
  return (
    <ol className="flex min-w-0 items-start gap-1 overflow-x-auto pb-1" aria-label="Adımlar">
      {steps.map((step, index) => {
        const n = index + 1;
        const done = n < current;
        const active = n === current;
        const content = (
          <>
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
                done || active ? "bg-primary text-primary-foreground" : "border border-input bg-card text-muted-foreground",
              )}
            >
              {done ? "✓" : n}
            </span>
            <span className="min-w-0 pt-1">
              <span className={cn("block text-[12px] font-medium", active ? "text-foreground" : "text-muted-foreground")}>{step}</span>
              <span className="block text-[11px] text-muted-foreground">{done ? "Tamamlandı" : active ? "Bu adım" : "Sırada"}</span>
            </span>
          </>
        );

        return (
          <li key={step} className="flex min-w-[88px] flex-1 items-start gap-2">
            {onStep ? (
              <button type="button" className="flex min-w-0 items-start gap-2 text-left" onClick={() => onStep(n)} aria-current={active ? "step" : undefined}>
                {content}
              </button>
            ) : (
              <div className="flex min-w-0 items-start gap-2" aria-current={active ? "step" : undefined}>
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function FormFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card/95 px-1 py-3 backdrop-blur", className)}>
      {children}
    </div>
  );
}

export function RowActionMenu({
  label,
  items,
}: {
  label: string;
  items: Array<{ label: string; onClick: () => void; danger?: boolean }>;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={label} onClick={(event) => event.stopPropagation()}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.map((item) => (
          <DropdownMenuItem
            key={item.label}
            className={item.danger ? "text-destructive" : undefined}
            onClick={(event) => {
              event.stopPropagation();
              item.onClick();
            }}
          >
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RecordSurface({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}>{children}</div>;
}
