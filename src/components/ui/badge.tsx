import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex h-[22px] max-w-full items-center gap-1 rounded-md border px-2 text-[12px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive: "border-transparent bg-[hsl(var(--danger-soft))] text-destructive hover:bg-[hsl(var(--danger-soft))]",
        outline: "border-border text-foreground",
        success: "border-transparent bg-[hsl(var(--success-soft))] text-success",
        warning: "border-transparent bg-[hsl(var(--warning-soft))] text-warning",
        info: "border-transparent bg-[hsl(var(--info-soft))] text-info",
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

export { Badge, badgeVariants };
