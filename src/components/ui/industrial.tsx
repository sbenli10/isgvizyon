import { forwardRef, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, CircleAlert, Info, ShieldAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, type ButtonProps } from "./button";
import { Card } from "./card";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

type IconButtonProps = Omit<ButtonProps, "size" | "aria-label"> & { label: string };

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, className, variant = "ghost", type = "button", ...props }, ref) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button {...props} ref={ref} type={type} variant={variant} size="icon"
          className={cn("ui-icon-button max-md:size-11", className)} aria-label={label} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  ),
);
IconButton.displayName = "IconButton";

type MetricProps = {
  title: string;
  value: string | number;
  icon: LucideIcon;
  subtitle?: string;
  className?: string;
};

export function KpiCard({ title, value, icon: Icon, subtitle, className }: MetricProps) {
  return (
    <Card className={cn("ui-metric bg-surface-elevated", className)}>
      <div>
        <p className="ui-label min-w-0">{title}</p>
        <Icon aria-hidden className="size-4 text-muted-foreground" />
      </div>
      <p className="ui-number">{value}</p>
      {subtitle && <p className="ui-caption">{subtitle}</p>}
    </Card>
  );
}

const icons = { info: Info, warning: AlertTriangle, danger: CircleAlert, success: CheckCircle2 };
type Tone = keyof typeof icons;

export function StatusIndicator({ tone, children }: { tone: Tone; children: ReactNode }) {
  const Icon = icons[tone];
  return <span className="ui-status rounded-md px-2 py-1" data-tone={tone}><Icon aria-hidden className="size-4" />{children}</span>;
}

export function RiskIndicator({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="ui-status ui-risk rounded-md px-2 py-1" data-tone={tone}>
      <ShieldAlert aria-hidden className="size-4" />
      <span>Risk: {children}</span>
    </span>
  );
}

type HeaderProps = { title: ReactNode; description?: ReactNode; actions?: ReactNode; icon?: LucideIcon };

function Header({ title, icon: Icon, description, actions, level: Heading }: HeaderProps & { level: "h1" | "h2" }) {
  return (
    <div className="ui-header flex min-w-0 flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <Heading className={cn("flex flex-wrap items-center gap-2", Heading === "h1" ? "ui-heading" : "ui-section")}>
          {Icon && <Icon aria-hidden className="size-5 shrink-0 text-primary" />}
          {title}
        </Heading>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader(props: HeaderProps) {
  return <Header {...props} level="h1" />;
}

export function SectionHeader(props: HeaderProps) {
  return <Header {...props} level="h2" />;
}
