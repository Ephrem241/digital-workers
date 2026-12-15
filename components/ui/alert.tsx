import { Check, Info, X, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type AlertTone = "success" | "info" | "warning" | "error";

/*
 * Tinted background, a 4px left border and a soft glow in the tone colour.
 * The round icon is decorative: the title carries the meaning, so the white
 * glyph on a bright fill (below 4.5:1) is allowed. Title is navy and body is
 * text colour; muted grey fails on these tints (4.3:1, lib/contrast.test.ts).
 */
const tones: Record<AlertTone, { box: string; dot: string; Icon: LucideIcon | "bang" }> = {
  success: { box: "bg-green-50 border-success-bright shadow-glow-success", dot: "bg-success-bright", Icon: Check },
  info: { box: "bg-info-50 border-info shadow-glow-info", dot: "bg-info", Icon: Info },
  warning: { box: "bg-warning-50 border-warning shadow-glow-warning", dot: "bg-warning", Icon: "bang" },
  error: { box: "bg-error-50 border-error-bright shadow-glow-error", dot: "bg-error-bright", Icon: X },
};

export type AlertProps = Omit<ComponentProps<"div">, "title"> & {
  tone: AlertTone;
  title?: string;
  children?: ReactNode;
  /** A dismiss control (see DismissibleAlert). */
  action?: ReactNode;
  /** "md" for notifications; "sm" for compact messages inside forms. */
  size?: "sm" | "md";
};

/** A status message. Errors are announced immediately, the rest politely. */
export function Alert({ tone, title, children, action, size = "md", className, ...props }: AlertProps) {
  const t = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-card border-l-4 text-navy",
        size === "md" ? "px-4 py-3.5" : "p-3.5",
        t.box,
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex shrink-0 items-center justify-center rounded-full text-white",
          size === "md" ? "size-8 [&_svg]:size-icon-md" : "size-6 [&_svg]:size-icon-sm",
          t.dot,
        )}
      >
        {t.Icon === "bang" ? (
          <span className={cn("leading-none font-extrabold", size === "md" ? "text-h4" : "text-small")}>!</span>
        ) : (
          <t.Icon strokeWidth={3} />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5">
        {title && <p className="text-small font-semibold">{title}</p>}
        {children && <div className={cn("text-text", size === "md" ? "text-caption" : "text-small")}>{children}</div>}
      </div>
      {action && <div className="-mt-1 -mr-1 shrink-0">{action}</div>}
    </div>
  );
}
