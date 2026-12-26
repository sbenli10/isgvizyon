import { AlertTriangle, CheckCircle2, Inbox, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type StateProps = {
  title: string;
  description?: string;
  className?: string;
};

export function LoadingState({ title = "Yükleniyor", description, className }: Partial<StateProps>) {
  return (
    <div className={cn("flex min-h-[180px] flex-col items-center justify-center gap-3 px-4 py-8 text-center", className)} role="status" aria-live="polite">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description ? <p className="max-w-md text-sm text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-muted", className)} aria-hidden="true" />;
}

export function EmptyState({ title, description, className }: StateProps) {
  return (
    <div className={cn("rounded-2xl border border-dashed border-border bg-muted/30 p-8 text-center", className)}>
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground">
        <Inbox className="h-6 w-6" />
      </div>
      <h2 className="mt-3 text-base font-semibold text-foreground">{title}</h2>
      {description ? <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function ErrorState({
  title,
  description,
  className,
  onRetry,
}: StateProps & { onRetry?: () => void }) {
  return (
    <div className={cn("rounded-2xl border border-amber-400/20 bg-amber-500/5 p-6 text-center", className)} role="alert">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h2 className="mt-3 text-base font-semibold text-foreground">{title}</h2>
      {description ? <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{description}</p> : null}
      {onRetry ? (
        <Button className="mt-4 min-h-11" onClick={onRetry}>
          Yeniden dene
        </Button>
      ) : null}
    </div>
  );
}

export function SuccessFeedback({ title, description, className }: StateProps) {
  return (
    <div className={cn("rounded-2xl border border-emerald-400/20 bg-emerald-500/5 p-4 text-left", className)} role="status">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-500" />
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>
      </div>
    </div>
  );
}
