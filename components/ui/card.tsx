import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type CardProps = ComponentProps<"div"> & {
  padding?: "none" | "md" | "lg";
  elevated?: boolean;
};

const paddings = {
  none: "",
  md: "p-4 sm:p-5",
  lg: "p-4 sm:p-6",
} as const;

/** White surface, 1px border, 16px radius. Shadows are optional and subtle. */
export function Card({
  padding = "lg",
  elevated = false,
  className,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-card border border-border bg-surface",
        elevated ? "shadow-md" : "shadow-sm",
        paddings[padding],
        className,
      )}
      {...props}
    />
  );
}
