import Link from "next/link";
import { CategoryIcon } from "./category-icon";

export type CategoryCardProps = {
  slug: string;
  name: string;
  href: string;
};

/** Tile with an icon and the category name; the whole tile is one link. */
export function CategoryCard({ slug, name, href }: CategoryCardProps) {
  return (
    <Link
      href={href}
      className="group flex min-h-32 flex-col items-center justify-center gap-3 rounded-card border border-border bg-surface p-4 text-center shadow-sm transition-colors hover:border-green hover:bg-green-50"
    >
      <span className="inline-flex size-14 items-center justify-center rounded-full bg-green-50 text-green transition-colors group-hover:bg-surface">
        <CategoryIcon slug={slug} className="size-7" />
      </span>
      <span className="text-small font-semibold text-navy">{name}</span>
    </Link>
  );
}
