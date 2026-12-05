import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT, ROUTES } from "@/lib/constants";
import type { Category } from "@/types";
import { CategoryCard } from "./category-card";

export function PopularCategories({ categories }: { categories: readonly Category[] }) {
  const t = HOME_TEXT.categories;
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="categories-title" className="py-14 lg:py-20">
      <Container className="flex flex-col gap-8">
        <SectionHeading
          id="categories-title"
          title={t.title}
          description={t.description}
          align="center"
        />
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 xl:grid-cols-8">
          {categories.map((c) => (
            <li key={c.slug} className="grid">
              <CategoryCard slug={c.slug} name={c.name} href={ROUTES.browseCategory(c.slug)} />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
