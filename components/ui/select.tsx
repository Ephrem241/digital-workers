import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fieldClasses } from "./input";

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
  error?: string;
};

/** Native select: keyboard, screen reader and mobile pickers work for free. */
export function Select({
  id,
  label,
  hideLabel = false,
  options,
  placeholder,
  icon,
  error,
  className,
  ...props
}: SelectProps) {
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className={cn("text-small font-medium text-text", hideLabel && "sr-only")}
      >
        {label}
      </label>
      <div className="relative">
        {icon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-green [&_svg]:size-5"
          >
            {icon}
          </span>
        )}
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={cn(
            fieldClasses,
            "cursor-pointer appearance-none pr-11 font-medium",
            icon ? "pl-12" : undefined,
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
          className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-navy"
        />
      </div>
      {error && (
        <p id={errorId} className="text-small font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}
