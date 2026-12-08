import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./category-icon";

export type CategoryCardProps = {
  slug: string;
  name: string;
  href: string;
  /** Replaces the category icon (for example on the "More" tile). Decorative. */
  icon?: ReactNode;
  /** Accessible name when the visible name is not enough. */
  ariaLabel?: string;
};

/*
 * Icon colour per category, from the brand palette. Decorative only: the
 * category name carries the meaning. Unknown categories use navy.
 */
const iconTone: Record<string, string> = {
  nannies: "text-green",
  drivers: "text-info",
  "delivery-workers": "text-navy",
  houseworkers: "text-green-700",
  chefs: "text-info",
  tutors: "text-navy",
  caregivers: "text-accent",
  "other-professionals": "text-navy",
};

/** Tile with an icon and the category name; the whole tile is one link. */
export function CategoryCard({ slug, name, href, icon, ariaLabel }: CategoryCardProps) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className="group flex h-full min-h-24 flex-col items-center justify-center gap-2 rounded-card bg-surface px-0.5 py-3 text-center shadow-md sm:min-h-32 sm:gap-3 sm:px-3 sm:py-5 ring-1 ring-border/60 transition-[box-shadow,translate] hover:-translate-y-0.5 hover:shadow-lg hover:ring-green/40 motion-reduce:hover:translate-y-0"
    >
      {icon ?? (
        <CategoryIcon
          slug={slug}
          className={cn("size-8 transition-transform sm:size-11 group-hover:scale-105", iconTone[slug] ?? "text-navy")}
        />
      )}
      <span className="text-caption leading-tight font-semibold break-words text-navy sm:text-small">{name}</span>
    </Link>
  );
}
