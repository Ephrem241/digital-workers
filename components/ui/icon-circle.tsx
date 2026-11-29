import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type IconCircleProps = {
  children: ReactNode;
  tone?: "green" | "navy";
  size?: "md" | "lg";
  className?: string;
};

/** A decorative icon on a soft tinted circle (features, empty states). */
export function IconCircle({
  children,
  tone = "green",
  size = "md",
  className,
}: IconCircleProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full",
        tone === "green" ? "bg-green-50 text-green" : "bg-navy-50 text-navy",
        size === "md" ? "size-10 [&_svg]:size-5" : "size-14 [&_svg]:size-7",
        className,
      )}
    >
      {children}
    </span>
  );
}
