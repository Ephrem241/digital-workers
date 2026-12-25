import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./category-icon";

export type CategoryCardProps = {
  slug: string;
  name: string;
  /** An uploaded icon's R2 key. */
  iconKey?: string | null;
  href: string;
  /** Replaces the category icon (for example on the "More" tile). Decorative. */
  icon?: ReactNode;
  /** Accessible name when the visible name is not enough. */
  ariaLabel?: string;
  /**
   * "surface" (default): white tile with a coloured icon, as on the homepage.
   * "tint": Light Green tile with the icon in a circle, as on the design
   * system board.
   */
  appearance?: "surface" | "tint";
  /** Marks the category currently being browsed. */
  current?: boolean;
  /** Design system page only: show the hover look. */
  forceState?: "hover";
};

/*
 * Icon colour per category, from the brand palette. Decorative only: the
 * category name carries the meaning. Unknown categories use navy.
 */
const iconTone: Record<string, string> = {
  nannies: "text-accent",
  drivers: "text-info",
  "delivery-workers": "text-accent",
  houseworkers: "text-green",
  chefs: "text-info",
  tutors: "text-navy",
  caregivers: "text-green",
  "other-professionals": "text-green-bright",
};

const lift =
  "transition-[box-shadow,translate] duration-150 hover:-translate-y-0.5 data-[state=hover]:-translate-y-0.5 motion-reduce:hover:translate-y-0";

/** Tile with an icon and the category name; the whole tile is one link. */
export function CategoryCard({
  slug,
  name,
  iconKey,
  href,
  icon,
  ariaLabel,
  appearance = "surface",
  current = false,
  forceState,
}: CategoryCardProps) {
  if (appearance === "tint") {
    return (
      <Link
        href={href}
        aria-label={ariaLabel}
        aria-current={current ? "page" : undefined}
        data-state={forceState}
        className={cn(
          "group flex h-full min-h-28 flex-col items-center justify-center gap-2.5 rounded-card border-[1.5px] bg-green-50 px-3 py-4 text-center",
          "hover:shadow-card data-[state=hover]:shadow-card",
          current ? "border-green" : "border-transparent",
          lift,
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-full bg-green-100 text-green [&_svg]:size-icon-xl"
        >
          {icon ?? <CategoryIcon slug={slug} iconKey={iconKey} className="size-icon-xl" />}
        </span>
        <span className="text-small leading-tight font-semibold break-words text-navy">{name}</span>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      aria-current={current ? "page" : undefined}
      data-state={forceState}
      className={cn(
        "group flex h-full min-h-24 flex-col items-center justify-center gap-2 rounded-card bg-surface px-0.5 py-3 text-center shadow-card ring-1 sm:min-h-28 sm:gap-3 sm:px-3 sm:py-4",
        "hover:shadow-card-hover hover:ring-green/40 data-[state=hover]:shadow-card-hover data-[state=hover]:ring-green/40",
        current ? "ring-green" : "ring-border/60",
        lift,
      )}
    >
      {icon ?? (
        <CategoryIcon
          slug={slug}
          iconKey={iconKey}
          className={cn("size-8 transition-transform sm:size-11 group-hover:scale-105", iconTone[slug] ?? "text-navy")}
        />
      )}
      <span className="text-caption leading-tight font-semibold break-words text-navy sm:text-small">{name}</span>
    </Link>
  );
}
