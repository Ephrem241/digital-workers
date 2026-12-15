import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "navy" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

// Pills, Semibold, with a coloured glow on the solid variants (spec 0001).
const base =
  "relative inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap " +
  "transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:translate-y-px " +
  "[&_svg]:size-icon-md [&_svg]:shrink-0 " +
  "disabled:pointer-events-none aria-busy:cursor-wait " +
  "disabled:not-aria-busy:bg-surface-muted disabled:not-aria-busy:text-subtle disabled:not-aria-busy:border-transparent disabled:not-aria-busy:shadow-none " +
  "aria-disabled:pointer-events-none aria-disabled:bg-surface-muted aria-disabled:text-subtle aria-disabled:border-transparent aria-disabled:shadow-none";

const variants: Record<ButtonVariant, string> = {
  // White on green is 4.65:1 (AA). Never put white text on accent.
  primary:
    "bg-green text-white shadow-glow-green hover:bg-green-hover hover:shadow-glow-green-strong data-[state=hover]:bg-green-hover data-[state=hover]:shadow-glow-green-strong",
  navy: "bg-navy text-white shadow-glow-navy hover:shadow-glow-navy-strong data-[state=hover]:shadow-glow-navy-strong",
  // green-700 on green-50 is 5.96:1; plain green would be 4.19:1.
  secondary: "bg-green-50 text-green-700 hover:bg-green-100 data-[state=hover]:bg-green-100",
  outline:
    "border-[1.5px] border-green bg-surface text-green hover:bg-green-50 hover:text-green-700 data-[state=hover]:bg-green-50 data-[state=hover]:text-green-700",
  ghost: "text-navy hover:bg-surface-muted data-[state=hover]:bg-surface-muted",
  // Destructive actions. Error red on white is 4.8:1 (AA).
  danger: "border-[1.5px] border-error bg-surface text-error hover:bg-error-50 data-[state=hover]:bg-error-50",
};

// sm is 36px for dense desktop UIs; it is padded to a 44px hit area on touch
// screens via min-h on coarse pointers.
const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-small [&_svg]:size-icon-sm pointer-coarse:min-h-11",
  md: "h-11 px-5 text-body",
  lg: "h-12 px-6 text-body",
};

/** Forces a visual state on the design system page only. */
export type ForcedState = "hover" | "focus";

export function buttonClasses({
  variant = "primary",
  size = "lg",
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}): string {
  return cn(
    base,
    variants[variant],
    sizes[size],
    fullWidth && "w-full",
    "data-[state=focus]:outline-2 data-[state=focus]:outline-offset-2 data-[state=focus]:outline-green",
    className,
  );
}

type CommonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** Icon shown after the label (for example an arrow). Decorative. */
  trailingIcon?: ReactNode;
  /** Icon shown before the label. Decorative. */
  leadingIcon?: ReactNode;
  /** Design system page only: show the hover or focus look without interaction. */
  forceState?: ForcedState;
};

export type ButtonProps = ComponentProps<"button"> &
  CommonProps & {
    /** Shows a spinner, keeps the label, and blocks clicks. */
    loading?: boolean;
  };

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
    />
  );
}

export function Button({
  variant,
  size,
  fullWidth,
  leadingIcon,
  trailingIcon,
  forceState,
  loading = false,
  disabled,
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      data-state={forceState}
      aria-busy={loading || undefined}
      // Loading keeps the variant colour (see base classes) but blocks clicks.
      disabled={disabled || loading}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {loading ? <Spinner /> : leadingIcon}
      {children}
      {trailingIcon}
    </button>
  );
}

export type ButtonLinkProps = ComponentProps<typeof Link> & CommonProps;

/** A link that looks like a button. Use for navigation, not for actions. */
export function ButtonLink({
  variant,
  size,
  fullWidth,
  leadingIcon,
  trailingIcon,
  forceState,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      data-state={forceState}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {leadingIcon}
      {children}
      {trailingIcon}
    </Link>
  );
}
