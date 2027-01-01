import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";

import { cn } from "@/lib/utils";

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>
>(({ className, value, max = 100, ...props }, ref) => {
  const limit = max > 0 ? max : 100;
  const progress = value == null ? null : Math.max(0, Math.min(value, limit));
  return (
    <ProgressPrimitive.Root
      ref={ref}
      value={progress}
      max={limit}
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-secondary ring-1 ring-inset ring-border", className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className="h-full w-full flex-1 bg-primary transition-transform duration-normal ease-standard"
        style={{ transform: `translateX(-${100 - ((progress ?? 0) / limit) * 100}%)` }}
      />
    </ProgressPrimitive.Root>
  );
});
Progress.displayName = ProgressPrimitive.Root.displayName;

export { Progress };
