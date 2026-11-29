import { SearchX, UsersRound } from "lucide-react";
import { ActiveFilters } from "@/components/search/active-filters";
import { ButtonLink } from "@/components/ui/button";
import { DemoNote } from "@/components/ui/demo-note";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import { BROWSE_TEXT, ROUTES } from "@/lib/constants";
import { browseHref, hasActiveFilters, type Page, type WorkerSearchParams } from "@/lib/worker-search";
import type { Category, WorkerSummary } from "@/types";
import { WorkerCard } from "./worker-card";

export type WorkerResultsProps = {
  result: Page<WorkerSummary>;
  params: WorkerSearchParams;
  categories: readonly Category[];
};

export function WorkerResults({ result, params, categories }: WorkerResultsProps) {
  const t = BROWSE_TEXT.results;
  const filtered = hasActiveFilters(params);

  return (
    <section aria-labelledby="results-title" className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="results-title" className="text-h4">
            {t.count(result.total)}
          </h2>
          {result.totalPages > 1 && (
            <p className="text-small text-muted">{t.pageOf(result.page, result.totalPages)}</p>
          )}
        </div>
        <ActiveFilters params={params} categories={categories} />
      </div>

      {result.items.some((w) => w.isDemo) && <DemoNote />}

      {result.items.length === 0 ? (
        <EmptyState filtered={filtered} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 xl:gap-6">
          {result.items.map((w) => (
            <li key={w.id} className="grid">
              <WorkerCard worker={w} />
            </li>
          ))}
        </ul>
      )}

      <Pagination
        currentPage={result.page}
        totalPages={result.totalPages}
        hrefForPage={(page) => browseHref(params, { page })}
        className="mt-4 flex justify-center"
      />
    </section>
  );
}

function EmptyState({ filtered }: { filtered: boolean }) {
  const t = BROWSE_TEXT.empty;
  return (
    <div className="flex flex-col items-center gap-4 rounded-card border border-dashed border-border bg-surface px-6 py-14 text-center">
      <IconCircle size="lg">{filtered ? <SearchX /> : <UsersRound />}</IconCircle>
      <h3 className="text-h4">{filtered ? t.noMatchTitle : t.noWorkersTitle}</h3>
      <p className="max-w-md text-muted">{filtered ? t.noMatchText : t.noWorkersText}</p>
      {filtered && (
        <ButtonLink href={ROUTES.browse} variant="outline" size="md">
          {BROWSE_TEXT.filters.clear}
        </ButtonLink>
      )}
    </div>
  );
}

/** Placeholder shown while results stream in. */
export function WorkerResultsSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-6 lg:grid-cols-[18rem_1fr] lg:gap-8">
      <p className="sr-only" role="status">
        {BROWSE_TEXT.results.loading}
      </p>
      <div aria-hidden="true" className="h-72 animate-pulse rounded-card bg-surface-muted lg:h-[30rem]" />
      <ul aria-hidden="true" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 xl:gap-6">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-80 animate-pulse rounded-card bg-surface-muted" />
        ))}
      </ul>
    </div>
  );
}
