import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type IconButtonTone = "navy" | "surface" | "primary" | "ghost" | "plain";
export type IconButtonSize = "sm" | "md";

const tones: Record<IconButtonTone, string> = {
  navy: "bg-navy text-white shadow-glow-navy hover:shadow-glow-navy-strong data-[state=hover]:shadow-glow-navy-strong",
  surface:
    "bg-surface text-navy shadow-card hover:text-green hover:shadow-card-hover data-[state=hover]:text-green data-[state=hover]:shadow-card-hover " +
    "aria-pressed:text-green",
  primary:
    "bg-green text-white shadow-glow-green hover:bg-green-hover hover:shadow-glow-green-strong data-[state=hover]:bg-green-hover data-[state=hover]:shadow-glow-green-strong",
  // No background: a bare navy icon (for example the heart on a worker card).
  plain: "text-navy hover:text-green data-[state=hover]:text-green aria-pressed:text-green",
  ghost: "text-muted hover:bg-surface-muted hover:text-navy data-[state=hover]:bg-surface-muted data-[state=hover]:text-navy",
};

// md is a 48px circle; sm is 36px visually with a 44px hit area on touch.
const sizes: Record<IconButtonSize, string> = {
  md: "size-12 [&_svg]:size-icon-lg",
  sm: "size-9 [&_svg]:size-icon-md pointer-coarse:size-11",
};

export function iconButtonClasses({
  tone = "surface",
  size = "md",
  className,
}: {
  tone?: IconButtonTone;
  size?: IconButtonSize;
  className?: string;
} = {}): string {
  return cn(
    "inline-flex shrink-0 items-center justify-center rounded-full transition-[background-color,color,box-shadow,transform] duration-150 active:translate-y-px",
    "[&_svg]:shrink-0 aria-pressed:[&_svg]:fill-current",
    "disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none",
    "data-[state=focus]:outline-2 data-[state=focus]:outline-offset-2 data-[state=focus]:outline-green",
    tones[tone],
    sizes[size],
    className,
  );
}

type CommonProps = {
  /** Accessible name. Required: the button shows only an icon. */
  label: string;
  /** The icon. Decorative; the label carries the meaning. */
  children: ReactNode;
  tone?: IconButtonTone;
  size?: IconButtonSize;
  /** Design system page only: show the hover or focus look without interaction. */
  forceState?: "hover" | "focus";
};

export type IconButtonProps = Omit<ComponentProps<"button">, "children" | "aria-label"> &
  CommonProps & {
    /** For toggles such as "save": sets aria-pressed and fills the icon. */
    pressed?: boolean;
  };

/** A round, icon-only button (arrow, heart, share, plus). */
export function IconButton({
  label,
  children,
  tone,
  size,
  pressed,
  forceState,
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      data-state={forceState}
      className={iconButtonClasses({ tone, size, className })}
      {...props}
    >
      <span aria-hidden="true" className="contents">
        {children}
      </span>
    </button>
  );
}

export type IconLinkProps = Omit<ComponentProps<typeof Link>, "children" | "aria-label"> & CommonProps;

/** The same look as IconButton for navigation. */
export function IconLink({ label, children, tone, size, forceState, className, ...props }: IconLinkProps) {
  return (
    <Link
      aria-label={label}
      data-state={forceState}
      className={iconButtonClasses({ tone, size, className })}
      {...props}
    >
      <span aria-hidden="true" className="contents">
        {children}
      </span>
    </Link>
  );
}
