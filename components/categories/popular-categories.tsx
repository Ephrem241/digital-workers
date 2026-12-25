import Link from "next/link";
import { ArrowRight, LayoutGrid } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Category } from "@/types";
import { CategoryCard } from "./category-card";

/** Phones show this many categories, then a "More" tile, as in the approved design. */
const PHONE_COUNT = 5;

export function PopularCategories({ categories }: { categories: readonly Category[] }) {
  const t = HOME_TEXT.categories;
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="categories-title" className="pt-6 pb-8 sm:py-12 lg:py-16">
      <Container className="flex flex-col gap-3 sm:gap-8">
        <SectionHeading
          id="categories-title"
          title={t.title}
          description={t.description}
          descriptionClassName="max-sm:hidden"
          align="center"
          centerFrom="lg"
          rules
          action={
            <Link
              href={ROUTES.browse}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-control text-small font-bold text-green hover:text-green-hover lg:hidden"
            >
              {t.viewAll}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          }
        />
        {/*
         * Phones: one row that scrolls sideways (the list bleeds to the screen
         * edges so tiles are not cut off by the page padding). From sm up: a grid.
         */}
        <ul className="relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 pt-1 pb-3 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:p-0 xl:grid-cols-8 [&::-webkit-scrollbar]:hidden">
          {categories.map((c, i) => (
            <li
              key={c.slug}
              className={cn("w-[4.625rem] shrink-0 snap-start sm:w-auto", i >= PHONE_COUNT && "max-sm:hidden")}
            >
              <CategoryCard
                slug={c.slug}
                iconKey={c.iconKey}
                name={t.shortNames[c.slug] ?? c.name}
                ariaLabel={t.shortNames[c.slug] ? c.name : undefined}
                href={ROUTES.browseCategory(c.slug)}
              />
            </li>
          ))}
          {categories.length > PHONE_COUNT && (
            <li className="w-[4.625rem] shrink-0 snap-start sm:hidden">
              <CategoryCard
                slug="more"
                name={t.more}
                href={ROUTES.browse}
                ariaLabel={t.moreLabel}
                icon={<LayoutGrid aria-hidden="true" className="size-8 fill-green text-green" />}
              />
            </li>
          )}
        </ul>
      </Container>
    </section>
  );
}
