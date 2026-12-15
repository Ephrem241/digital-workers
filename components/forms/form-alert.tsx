import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";

/**
 * A message box for forms and pages, built on Alert (compact size). Every tone
 * has an icon and navy text, so status is never colour alone. Errors are
 * announced to screen readers and can take focus after a failed submit.
 */
export function FormAlert({
  tone,
  title,
  children,
  className,
}: {
  tone: "error" | "success" | "info";
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Alert
      tone={tone}
      title={title}
      size="sm"
      // Lets forms move focus here after a failed submit.
      tabIndex={tone === "error" ? -1 : undefined}
      className={className}
    >
      {children}
    </Alert>
  );
}
