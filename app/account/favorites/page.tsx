import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, ChevronRight, Heart, Lightbulb, SearchX, Star } from "lucide-react";
import { ClearFavoritesButton } from "@/components/account/clear-favorites-button";
import { ComparePanel } from "@/components/account/compare-panel";
import { EmptyList, ListError } from "@/components/account/list-states";
import { SavedWorkerCard } from "@/components/account/saved-worker-card";
import { SavedWorkersSearch } from "@/components/account/saved-workers-search";
import { ButtonLink } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { ACCOUNT_PAGE_SIZE } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { favoritesHref, MAX_COMPARE, parseFavoritesParams, toggleCompare, type FavoritesParams } from "@/lib/favorites";
import { getMyComparison, getMyDashboardSummary, listMySavedWorkers } from "@/lib/services/account";

const t = ACCOUNT_TEXT.favorites;

export const metadata: Metadata = { title: t.pageTitle, robots: { index: false } };

const GRID = "grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";
const PANEL = "flex flex-col gap-5 rounded-card bg-surface p-4 shadow-card ring-1 ring-border/60 sm:p-5";

/**
 * Saved workers and their comparison (spec 0008). Search, sort, page and the
 * selection live in the URL; every read is live and per customer.
 */
export default function FavoritesPage({ searchParams }: PageProps<"/account/favorites">) {
  return (
    <Suspense
      fallback={
        <>
          <Heading total={null} />
          <FavoritesSkeleton />
        </>
      }
    >
      {searchParams.then((sp) => (
        <FavoritesContent requested={parseFavoritesParams(sp)} />
      ))}
    </Suspense>
  );
}

async function FavoritesContent({ requested }: { requested: FavoritesParams }) {
  const [list, comparison, summary] = await Promise.all([
    listMySavedWorkers(requested.page, ACCOUNT_PAGE_SIZE, { q: requested.q, sort: requested.sort }),
    getMyComparison(requested.compare),
    getMyDashboardSummary(),
  ]);

  if (list.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.accountFavorites));
  if (list.kind !== "ok") {
    return (
      <>
        <Heading total={null} />
        <ListError />
      </>
    );
  }

  // Past the last page, for example after removing its only worker.
  if (list.page.total === 0 && requested.page > 1) {
    redirect(favoritesHref(ROUTES.accountFavorites, { ...requested, page: 1 }));
  }

  // All saved workers, not only the ones matching the search.
  const total = summary.kind === "ok" ? summary.summary.saved : list.page.total;
  if (list.page.total === 0 && (total === 0 || !requested.q)) {
    return (
      <>
        <Heading total={0} />
        <EmptyList icon={<Heart aria-hidden="true" />} title={t.emptyTitle} text={t.emptyText} />
      </>
    );
  }

  // Drop picked ids the database did not return (removed or hidden workers).
  const params: FavoritesParams =
    comparison.kind === "ok" ? { ...requested, compare: comparison.workers.map((w) => w.workerId) } : requested;
  const full = params.compare.length >= MAX_COMPARE;
  const clearSearchHref = favoritesHref(ROUTES.accountFavorites, { ...params, q: "", page: 1 });

  return (
    <>
      <Heading total={total} />
      <div className="flex flex-col gap-6">
        <section aria-labelledby="saved-title" className={PANEL}>
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="saved-title" tabIndex={-1} className="flex shrink-0 items-center gap-3 text-h4 font-bold outline-none">
              <Heart aria-hidden="true" className="size-6 shrink-0 fill-current text-green" />
              {t.savedTitle(total)}
            </h2>
            <SavedWorkersSearch params={params} />
            <ClearFavoritesButton total={total} />
          </div>

          {params.q && list.page.total > 0 && (
            <p className="flex flex-wrap items-center gap-x-3 text-small text-muted">
              <span role="status">{t.matches(list.page.total, params.q)}</span>
              <Link
                href={clearSearchHref}
                scroll={false}
                className="relative rounded-sm font-semibold text-green before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:text-green-700 hover:underline"
              >
                {t.clearSearch}
              </Link>
            </p>
          )}
          {full && (
            <p id="compare-full" className="rounded-control bg-green-50 px-4 py-2.5 text-small text-text">
              {ACCOUNT_TEXT.compare.full}
            </p>
          )}

          {list.page.total === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <SearchX aria-hidden="true" className="size-8 text-muted" />
              <p className="text-h4 text-navy">{t.noMatchTitle}</p>
              <p role="status" className="max-w-full break-words text-muted">
                {t.noMatchText(params.q)}
              </p>
              <ButtonLink href={clearSearchHref} scroll={false} variant="outline" size="md">
                {t.clearSearch}
              </ButtonLink>
            </div>
          ) : (
            <ul className={GRID}>
              {list.page.items.map((w) => {
                const selected = params.compare.includes(w.workerId);
                const compare = toggleCompare(params.compare, w.workerId);
                return (
                  <li key={w.workerId} className="flex min-w-0">
                    <SavedWorkerCard
                      worker={w}
                      selected={selected}
                      compareHref={
                        selected || !full ? favoritesHref(ROUTES.accountFavorites, { ...params, compare }) : null
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}

          {list.page.totalPages > 1 && (
            <Pagination
              currentPage={list.page.page}
              totalPages={list.page.totalPages}
              hrefForPage={(page) => favoritesHref(ROUTES.accountFavorites, { ...params, page })}
            />
          )}
        </section>

        <ComparePanel workers={comparison.kind === "ok" ? comparison.workers : null} params={params} />
        <Tip />
      </div>
    </>
  );
}

/** Title row. `total` is null while it loads or when it is unknown. */
function Heading({ total }: { total: number | null }) {
  return (
    <div className="flex flex-col gap-5 pb-6 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-4">
        <Heart aria-hidden="true" className="size-10 shrink-0 fill-current text-green lg:size-14" />
        <div className="flex flex-col gap-1">
          <h1 id="favorites-title" tabIndex={-1} className="text-h1 font-bold text-navy outline-none">
            {t.pageTitle}
          </h1>
          <p className="text-body text-text">{t.pageText}</p>
        </div>
      </div>
      {total !== null && total > 0 && (
        <Link
          href={ROUTES.browse}
          className="flex shrink-0 items-center gap-3 rounded-card bg-green-50 p-3.5 ring-1 ring-green-100 transition-colors hover:bg-green-100"
        >
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-green-100">
            <Star className="size-6 fill-accent text-accent" />
          </span>
          <span className="flex flex-1 flex-col">
            <span className="font-bold text-navy">{t.summary(total)}</span>
            <span className="text-caption text-text">{t.summaryText}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-green-700" />
        </Link>
      )}
    </div>
  );
}

function Tip() {
  const c = ACCOUNT_TEXT.compare;
  return (
    <aside className="flex flex-col gap-3 rounded-card bg-green-50 px-5 py-4 ring-1 ring-green-100 md:flex-row md:items-center">
      <div className="flex flex-1 items-center gap-4">
        <Lightbulb aria-hidden="true" className="size-8 shrink-0 fill-accent text-accent" />
        <p className="text-small text-text">
          <strong className="font-bold text-navy">{c.tipLabel}</strong> {c.tip}
        </p>
      </div>
      <Link
        href={ROUTES.faqs}
        aria-label={c.learnMoreLabel}
        className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm text-small font-semibold text-green-700 underline underline-offset-4 max-md:self-end"
      >
        {c.learnMore}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </aside>
  );
}

function FavoritesSkeleton() {
  return (
    <div aria-busy="true" aria-label={ACCOUNT_TEXT.loading}>
      <div aria-hidden="true" className="flex animate-pulse flex-col gap-6 motion-reduce:animate-none">
        <div className={PANEL}>
          <div className="h-11 rounded-full bg-surface-muted" />
          <div className={GRID}>
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-60 rounded-card bg-surface-muted" />
            ))}
          </div>
        </div>
        <div className={PANEL}>
          <div className="h-12 w-72 max-w-full rounded-control bg-surface-muted" />
          <div className="h-56 rounded-card bg-surface-muted" />
        </div>
      </div>
    </div>
  );
}
