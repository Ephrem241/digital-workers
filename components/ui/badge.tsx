import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "success" | "info" | "warning" | "error" | "neutral";

// Tinted background + dark text: every pair passes AA for small text.
// Status is never colour alone: always pass a text label, ideally an icon too.
const tones: Record<BadgeTone, string> = {
  success: "bg-green-100 text-green-700",
  info: "bg-navy-50 text-navy",
  warning: "bg-warning-50 text-navy [&_svg]:text-warning",
  error: "bg-error-50 text-error",
  neutral: "bg-surface-muted text-muted",
};

export type BadgeProps = {
  tone?: BadgeTone;
  /** Decorative icon; the text carries the meaning. */
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function Badge({ tone = "neutral", icon, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption font-semibold [&_svg]:size-3.5 [&_svg]:shrink-0",
        tones[tone],
        className,
      )}
    >
      {icon && <span aria-hidden="true" className="contents">{icon}</span>}
      {children}
    </span>
  );
}
