import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Heart } from "lucide-react";
import { FavoriteCard } from "@/components/account/favorite-card";
import { EmptyList, ListError } from "@/components/account/list-states";
import { AccountPageHeading } from "@/components/account/page-heading";
import { Pagination } from "@/components/ui/pagination";
import { pageFromParam } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { listMySavedWorkers } from "@/lib/services/account";

export const metadata: Metadata = { title: ACCOUNT_TEXT.favorites.title, robots: { index: false } };

const GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

export default function FavoritesPage({ searchParams }: PageProps<"/account/favorites">) {
  const t = ACCOUNT_TEXT.favorites;
  return (
    <>
      <AccountPageHeading title={t.title} text={t.text} />
      <Suspense fallback={<FavoritesSkeleton />}>
        {searchParams.then((sp) => (
          <FavoritesContent page={pageFromParam(sp.page)} />
        ))}
      </Suspense>
    </>
  );
}

async function FavoritesContent({ page }: { page: number }) {
  const result = await listMySavedWorkers(page);
  const t = ACCOUNT_TEXT.favorites;

  if (result.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.accountFavorites));
  if (result.kind !== "ok") return <ListError />;
  if (result.page.total === 0) {
    return <EmptyList icon={<Heart aria-hidden="true" />} title={t.emptyTitle} text={t.emptyText} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-small text-muted">
        {t.count(result.page.total)} · Page {result.page.page} of {result.page.totalPages}
      </p>
      <ul className={GRID}>
        {result.page.items.map((w) => (
          <li key={w.workerId} className="grid">
            <FavoriteCard worker={w} />
          </li>
        ))}
      </ul>
      {result.page.totalPages > 1 && (
        <Pagination
          currentPage={result.page.page}
          totalPages={result.page.totalPages}
          hrefForPage={(p) => ROUTES.accountPage(ROUTES.accountFavorites, p)}
        />
      )}
    </div>
  );
}

function FavoritesSkeleton() {
  return (
    <div aria-busy="true" aria-label={ACCOUNT_TEXT.favorites.title}>
      <div aria-hidden="true" className={`${GRID} animate-pulse motion-reduce:animate-none`}>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-72 rounded-card bg-surface-muted" />
        ))}
      </div>
    </div>
  );
}
