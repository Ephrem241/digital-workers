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

// White pill with a coloured border, for badges sitting on photos.
const outlines: Record<BadgeTone, string> = {
  success: "border-[1.5px] border-green bg-surface text-green-700 shadow-card [&_svg]:text-green",
  info: "border-[1.5px] border-info bg-surface text-navy shadow-card [&_svg]:text-info",
  warning: "border-[1.5px] border-warning bg-surface text-navy shadow-card [&_svg]:text-warning",
  error: "border-[1.5px] border-error bg-surface text-error shadow-card",
  neutral: "border-[1.5px] border-border bg-surface text-muted shadow-card",
};

export type BadgeProps = {
  tone?: BadgeTone;
  /** tint (default) for text areas; outline for badges over photos. */
  appearance?: "tint" | "outline";
  /** sm (default) 12px text; md 14px, for badges on large cards. */
  size?: "sm" | "md";
  /** Decorative icon; the text carries the meaning. */
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function Badge({
  tone = "neutral",
  appearance = "tint",
  size = "sm",
  icon,
  children,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-semibold [&_svg]:shrink-0",
        size === "sm" ? "px-3 py-1 text-caption [&_svg]:size-3.5" : "px-3.5 py-1.5 text-small [&_svg]:size-icon-sm",
        appearance === "outline" ? outlines[tone] : tones[tone],
        className,
      )}
    >
      {icon && <span aria-hidden="true" className="contents">{icon}</span>}
      {children}
    </span>
  );
}
