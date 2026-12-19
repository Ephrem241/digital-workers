import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { RequiredMark } from "./required-mark";

/**
 * Shared field look: white, 1px border, soft card shadow, green border and
 * focus glow when focused, bright red border when invalid. 12px radius here
 * (selects, textareas, file inputs); text inputs add rounded-full (pills).
 */
export const fieldClasses =
  "h-12 w-full rounded-control border border-border bg-surface px-4 text-body text-text shadow-card " +
  "placeholder:text-muted transition-[border-color,box-shadow] duration-150 " +
  "focus:border-green focus:shadow-focus focus:outline-none " +
  "data-[state=focus]:border-green data-[state=focus]:shadow-focus " +
  "disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-subtle disabled:shadow-none " +
  "aria-invalid:border-error-bright aria-invalid:focus:shadow-focus-error";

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
  /** Show a red star after the label. Pair it with `required`. */
  requiredMark?: boolean;
  /** Tighter padding and smaller text on phones, for fields packed into one row. */
  compact?: boolean;
  /** Design system page only: show the focus look without focusing. */
  forceState?: "focus";
};

export function Input({
  id,
  label,
  hideLabel = false,
  icon,
  hint,
  error,
  requiredMark = false,
  compact = false,
  forceState,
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
        {requiredMark && <RequiredMark />}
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
          data-state={forceState}
          className={cn(
            fieldClasses,
            "rounded-full",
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
