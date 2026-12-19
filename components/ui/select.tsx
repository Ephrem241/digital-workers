import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fieldClasses } from "./input";
import { RequiredMark } from "./required-mark";

export type SelectOption = { value: string; label: string };

export type SelectProps = Omit<ComponentProps<"select">, "id" | "children"> & {
  id: string;
  label: string;
  hideLabel?: boolean;
  options: readonly SelectOption[];
  /** Shown as the first, empty option. */
  placeholder?: string;
  /** Decorative icon shown inside the field on the left (for example MapPin). */
  icon?: ReactNode;
  /** Help text under the field, linked to it for screen readers. */
  hint?: string;
  error?: string;
  /** Show a red star after the label. Pair it with `required`. */
  requiredMark?: boolean;
  /** Tighter padding and smaller text on phones, for fields packed into one row. */
  compact?: boolean;
  /** Design system page only: show the focus look without focusing. */
  forceState?: "focus";
};

/** Native select: keyboard, screen reader and mobile pickers work for free. */
export function Select({
  id,
  label,
  hideLabel = false,
  options,
  placeholder,
  icon,
  hint,
  error,
  requiredMark = false,
  compact = false,
  forceState,
  className,
  ...props
}: SelectProps) {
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
              "pointer-events-none absolute inset-y-0 left-4 flex items-center text-green [&_svg]:size-5",
              compact && "max-sm:left-2 max-sm:[&_svg]:size-4",
            )}
          >
            {icon}
          </span>
        )}
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          data-state={forceState}
          className={cn(
            fieldClasses,
            "h-13 cursor-pointer appearance-none pr-11 font-semibold text-navy",
            icon ? "pl-12" : undefined,
            compact &&
              (icon ? "max-sm:pr-5 max-sm:pl-7 max-sm:text-small" : "max-sm:pr-5 max-sm:pl-2.5 max-sm:text-small"),
            className,
          )}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-navy",
            compact && "max-sm:right-1.5 max-sm:size-4",
          )}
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
