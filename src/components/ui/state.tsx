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
  return <div className={cn("animate-pulse rounded-md bg-secondary motion-reduce:animate-none", className)} aria-hidden="true" />;
}

export function EmptyState({ title, description, className }: StateProps) {
  return (
    <div className={cn("rounded-lg border border-dashed border-border bg-surface-subtle p-6 text-center", className)}>
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md border border-border bg-background text-muted-foreground">
        <Inbox className="h-6 w-6" />
      </div>
      <h2 className="mt-3 break-words text-base font-semibold text-foreground">{title}</h2>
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
    <div className={cn("rounded-lg border border-destructive/30 bg-card p-6 text-center", className)} role="alert">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md bg-destructive-subtle text-destructive">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h2 className="mt-3 break-words text-base font-semibold text-foreground">{title}</h2>
      {description ? <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{description}</p> : null}
      {onRetry ? (
        <Button type="button" className="mt-4 min-h-11" onClick={onRetry}>
          Yeniden dene
        </Button>
      ) : null}
    </div>
  );
}

export function SuccessFeedback({ title, description, className }: StateProps) {
  return (
    <div className={cn("rounded-lg border border-success/30 bg-success-subtle p-4 text-left", className)} role="status">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 text-success" />
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>
      </div>
    </div>
  );
}
