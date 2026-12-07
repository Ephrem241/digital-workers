import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT, ROUTES } from "@/lib/constants";
import type { Category } from "@/types";
import { CategoryCard } from "./category-card";

export function PopularCategories({ categories }: { categories: readonly Category[] }) {
  const t = HOME_TEXT.categories;
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="categories-title" className="pt-8 pb-10 sm:py-12 lg:py-16">
      <Container className="flex flex-col gap-5 sm:gap-8">
        <SectionHeading
          id="categories-title"
          title={t.title}
          description={t.description}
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
        <ul className="relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-3 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:p-0 xl:grid-cols-8 [&::-webkit-scrollbar]:hidden">
          {categories.map((c) => (
            <li key={c.slug} className="w-[6.5rem] shrink-0 snap-start sm:w-auto">
              <CategoryCard slug={c.slug} name={c.name} href={ROUTES.browseCategory(c.slug)} />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
