import { useId } from "react";
import { cn } from "@/lib/utils";
import { AreaPath } from "./area-path";

/** The shape of a figure over the period. Decorative: the chart below has the values. */
export function Sparkline({ values, className }: { values: readonly number[]; className?: string }) {
  const id = useId();
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      // The line is 2px wide; overflow keeps its top half at the highest point.
      className={cn("h-12 w-full overflow-visible", className)}
    >
      <AreaPath id={id} values={values} max={Math.max(...values, 0)} />
    </svg>
  );
}
