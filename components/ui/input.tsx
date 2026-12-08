import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const fieldClasses =
  "h-12 w-full rounded-control border border-border bg-surface px-4 text-body text-text shadow-sm " +
  "placeholder:text-subtle transition-colors " +
  "focus:border-green focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-green/30 " +
  "disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-subtle " +
  "aria-invalid:border-error";

export type InputProps = Omit<ComponentProps<"input">, "id"> & {
  /** Required so the label, hint and error can be linked. */
  id: string;
  label: string;
  /** Keep the label for screen readers but hide it visually. */
  hideLabel?: boolean;
  /** Decorative icon shown inside the field on the left. */
  icon?: ReactNode;
  hint?: string;
  error?: string;
  /** Tighter padding and smaller text on phones, for fields packed into one row. */
  compact?: boolean;
};

export function Input({
  id,
  label,
  hideLabel = false,
  icon,
  hint,
  error,
  compact = false,
  className,
  ...props
}: InputProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={cn("text-small font-medium text-text", hideLabel && "sr-only")}>
        {label}
      </label>
      <div className="relative">
        {icon && (
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-y-0 left-4 flex items-center text-muted [&_svg]:size-5",
              compact && "max-sm:left-2.5 max-sm:[&_svg]:size-4",
            )}
          >
            {icon}
          </span>
        )}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            fieldClasses,
            icon ? "pl-12" : undefined,
            compact && (icon ? "max-sm:pr-1 max-sm:pl-8 max-sm:text-small" : "max-sm:px-3 max-sm:text-small"),
            className,
          )}
          {...props}
        />
      </div>
      {hint && (
        <p id={hintId} className="text-small text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-small font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}
