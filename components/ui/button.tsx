import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "navy" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-colors " +
  "disabled:pointer-events-none disabled:bg-surface-muted disabled:text-subtle disabled:border-transparent " +
  "aria-disabled:pointer-events-none aria-disabled:bg-surface-muted aria-disabled:text-subtle aria-disabled:border-transparent";

const variants: Record<ButtonVariant, string> = {
  // White on green is 4.65:1 (AA). Never put white text on accent.
  primary: "bg-green text-white hover:bg-green-hover",
  navy: "bg-navy text-white hover:bg-navy/90",
  secondary: "bg-green-50 text-green-700 hover:bg-green-100",
  outline: "border border-green bg-surface text-green hover:bg-green-50",
  ghost: "text-navy hover:bg-surface-muted",
  // Destructive actions. Error red on white is 4.8:1 (AA).
  danger: "border border-error bg-surface text-error hover:bg-error-50",
};

// sm is 36px for dense desktop UIs; it is padded to a 44px hit area on touch
// screens via min-h on coarse pointers.
const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-small pointer-coarse:min-h-11",
  md: "h-11 px-5 text-body",
  lg: "h-12 px-6 text-body",
};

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
  return cn(base, variants[variant], sizes[size], fullWidth && "w-full", className);
}

type CommonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** Icon shown after the label (for example an arrow). Decorative. */
  trailingIcon?: ReactNode;
  /** Icon shown before the label. Decorative. */
  leadingIcon?: ReactNode;
};

export type ButtonProps = ComponentProps<"button"> & CommonProps;

export function Button({
  variant,
  size,
  fullWidth,
  leadingIcon,
  trailingIcon,
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {leadingIcon}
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
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link className={buttonClasses({ variant, size, fullWidth, className })} {...props}>
      {leadingIcon}
      {children}
      {trailingIcon}
    </Link>
  );
}
