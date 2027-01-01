import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full items-center break-words gap-1 rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive: "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
        outline: "border-border bg-surface-subtle text-foreground",
        success: "bg-success-subtle text-success border-success/30",
        warning: "bg-warning-subtle text-warning border-warning/30",
        info: "bg-info-subtle text-info border-info/30",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

type StatusTone = "success" | "warning" | "danger" | "info";
type RiskLevel = "low" | "medium" | "high" | "critical";

const statusStyles = {
  success: "bg-success-subtle text-success border-success/30",
  warning: "bg-warning-subtle text-warning border-warning/30",
  danger: "bg-destructive-subtle text-destructive border-destructive/30",
  info: "bg-info-subtle text-info border-info/30",
};

const riskStyles = {
  low: "bg-success-subtle text-risk-low border-risk-low/30",
  medium: "bg-warning-subtle text-risk-medium border-risk-medium/30",
  high: "bg-warning-subtle text-risk-high border-risk-high/30",
  critical: "bg-destructive-subtle text-risk-critical border-risk-critical/30",
};

function StatusBadge({ tone, className, ...props }: Omit<BadgeProps, "variant"> & { tone: StatusTone }) {
  return <Badge variant="outline" className={cn(statusStyles[tone], className)} {...props} />;
}

function RiskBadge({ level, className, ...props }: Omit<BadgeProps, "variant"> & { level: RiskLevel }) {
  return <Badge variant="outline" className={cn(riskStyles[level], className)} {...props} />;
}

export { Badge, badgeVariants, StatusBadge, RiskBadge };
export type { StatusTone, RiskLevel };
