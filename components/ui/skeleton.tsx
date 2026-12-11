/**
 * Developer note: Reusable UI primitive (button, dialog, table, input, etc.).
 * File: components/ui/skeleton.tsx
 */

import { cn } from "@/lib/utils";

// Helper function `Skeleton`.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("bg-muted animate-pulse rounded-md", className)}
      {...props}
    />
  );
}

export { Skeleton };
