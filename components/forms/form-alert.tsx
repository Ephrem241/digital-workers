import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  error: { box: "bg-error-50", icon: <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-error" /> },
  success: { box: "bg-green-50", icon: <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-green" /> },
  info: { box: "bg-warning-50", icon: <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-navy" /> },
} as const;

/**
 * A message box for forms and pages. Text is navy on a tinted background (AA
 * contrast) and every tone has an icon, so status is never colour alone.
 * Errors are announced to screen readers.
 */
export function FormAlert({
  tone,
  title,
  children,
  className,
}: {
  tone: keyof typeof tones;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  const t = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      // Lets forms move focus here after a failed submit.
      tabIndex={tone === "error" ? -1 : undefined}
      className={cn("flex gap-3 rounded-control p-4 text-small text-navy", t.box, className)}
    >
      {t.icon}
      <div className="flex flex-col gap-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}
