import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ChipVariant = "default" | "outline";

/**
 * A 32px pill for categories and filters. The visible pill is 32px tall; a
 * transparent ::before extends the hit area to 44px for touch.
 * Selected chips are green with white text (4.65:1).
 */
export function chipClasses({
  variant = "default",
  selected = false,
  className,
}: {
  variant?: ChipVariant;
  selected?: boolean;
  className?: string;
} = {}): string {
  return cn(
    "relative inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-small font-semibold whitespace-nowrap",
    "transition-[background-color,border-color,color] duration-150",
    // Fixed 44px, centred: an inset would shrink by the border width.
    "before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']",
    "[&_svg]:size-icon-sm [&_svg]:shrink-0",
    "disabled:pointer-events-none disabled:opacity-50",
    "data-[state=focus]:outline-2 data-[state=focus]:outline-offset-2 data-[state=focus]:outline-green",
    selected
      ? "bg-green text-white shadow-glow-green"
      : variant === "outline"
        ? "border border-border bg-surface text-navy hover:border-green hover:text-green-700 data-[state=hover]:border-green data-[state=hover]:text-green-700"
        : "bg-surface-muted text-navy hover:bg-green-50 hover:text-green-700 data-[state=hover]:bg-green-50 data-[state=hover]:text-green-700",
    className,
  );
}

type CommonProps = {
  children: ReactNode;
  variant?: ChipVariant;
  /** Decorative icon before the label (for example Plus or X). */
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  /** Design system page only. */
  forceState?: "hover" | "focus";
};

export type ChipLinkProps = Omit<ComponentProps<typeof Link>, "children"> &
  CommonProps & {
    /** Marks the chip for the page or filter currently shown. */
    current?: boolean;
  };

/** A chip that navigates (filters in the URL). */
export function ChipLink({
  children,
  variant,
  leadingIcon,
  trailingIcon,
  current = false,
  forceState,
  className,
  ...props
}: ChipLinkProps) {
  return (
    <Link
      aria-current={current ? "true" : undefined}
      data-state={forceState}
      className={chipClasses({ variant, selected: current, className })}
      {...props}
    >
      {leadingIcon && <span aria-hidden="true" className="contents">{leadingIcon}</span>}
      {children}
      {trailingIcon && <span aria-hidden="true" className="contents">{trailingIcon}</span>}
    </Link>
  );
}

export type ChipButtonProps = Omit<ComponentProps<"button">, "children"> &
  CommonProps & {
    /** Toggle state; sets aria-pressed. */
    selected?: boolean;
  };

/** A chip that toggles a choice in place. */
export function ChipButton({
  children,
  variant,
  leadingIcon,
  trailingIcon,
  selected,
  forceState,
  className,
  type = "button",
  ...props
}: ChipButtonProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      data-state={forceState}
      className={chipClasses({ variant, selected: !!selected, className })}
      {...props}
    >
      {leadingIcon && <span aria-hidden="true" className="contents">{leadingIcon}</span>}
      {children}
      {trailingIcon && <span aria-hidden="true" className="contents">{trailingIcon}</span>}
    </button>
  );
}
