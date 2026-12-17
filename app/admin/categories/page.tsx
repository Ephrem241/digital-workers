import type { Metadata } from "next";
import { Suspense } from "react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { BackToWorkers } from "@/components/admin/back-link";
import { CategoryRow, NewCategoryForm } from "@/components/admin/category-forms";
import { ADMIN_TEXT } from "@/lib/constants";
import { listAdminCategories } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.categories.title };

export default function AdminCategoriesPage() {
  const t = ADMIN_TEXT.categories;
  return (
    <>
      <div className="flex max-w-2xl flex-col gap-2">
        <BackToWorkers />
        <h1 className="text-h2">{t.title}</h1>
        <p className="text-muted">{t.text}</p>
      </div>
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={4} /></div>}>
        <CategoriesContent />
      </Suspense>
    </>
  );
}

async function CategoriesContent() {
  // listAdminCategories checks the admin, so nothing here (not even the
  // empty "add" form) renders for anyone else.
  const categories = await listAdminCategories();
  if (!categories) return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  const t = ADMIN_TEXT.categories;

  return (
    <div className="flex flex-col gap-8">
      <NewCategoryForm />
      <section aria-labelledby="category-list-title" className="flex flex-col gap-4">
        <h2 id="category-list-title" className="text-h4">
          {t.listLabel}
        </h2>
        {categories.length === 0 ? (
          <p className="text-muted">{t.empty}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {categories.map((c) => (
              <li key={c.id}>
                <CategoryRow category={c} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
