import Link from "next/link";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./category-icon";

export type CategoryCardProps = {
  slug: string;
  name: string;
  href: string;
};

/*
 * Icon colour per category, from the brand palette. Decorative only: the
 * category name carries the meaning. Unknown categories use navy.
 */
const iconTone: Record<string, string> = {
  nannies: "text-warning",
  drivers: "text-info",
  "delivery-workers": "text-error",
  houseworkers: "text-green",
  chefs: "text-info",
  tutors: "text-navy",
  caregivers: "text-accent",
  "other-professionals": "text-navy",
};

/** Tile with an icon and the category name; the whole tile is one link. */
export function CategoryCard({ slug, name, href }: CategoryCardProps) {
  return (
    <Link
      href={href}
      className="group flex h-full min-h-28 flex-col items-center justify-center gap-2.5 rounded-card bg-surface px-2 py-4 text-center shadow-md sm:min-h-32 sm:gap-3 sm:px-3 sm:py-5 ring-1 ring-border/60 transition-[box-shadow,translate] hover:-translate-y-0.5 hover:shadow-lg hover:ring-green/40 motion-reduce:hover:translate-y-0"
    >
      <CategoryIcon
        slug={slug}
        className={cn("size-9 transition-transform sm:size-11 group-hover:scale-105", iconTone[slug] ?? "text-navy")}
      />
      <span className="text-caption font-semibold text-navy sm:text-small">{name}</span>
    </Link>
  );
}
