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
      className="group flex h-full min-h-32 flex-col items-center justify-center gap-3 rounded-card bg-surface px-3 py-5 text-center shadow-md ring-1 ring-border/60 transition-[box-shadow,translate] hover:-translate-y-0.5 hover:shadow-lg hover:ring-green/40 motion-reduce:hover:translate-y-0"
    >
      <CategoryIcon
        slug={slug}
        className={cn("size-11 transition-transform group-hover:scale-105", iconTone[slug] ?? "text-navy")}
      />
      <span className="text-small font-semibold text-navy">{name}</span>
    </Link>
  );
}
