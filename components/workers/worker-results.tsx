import { SearchX, UsersRound } from "lucide-react";
import { ActiveFilters } from "@/components/search/active-filters";
import { SortSelect } from "@/components/search/sort-select";
import { ViewToggle } from "@/components/search/view-toggle";
import { ButtonLink } from "@/components/ui/button";
import { DemoNote } from "@/components/ui/demo-note";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import { BROWSE_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  browseHref,
  DEFAULT_SEARCH,
  hasActiveFilters,
  resultRange,
  type Page,
  type WorkerSearchParams,
} from "@/lib/worker-search";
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
  const { from, to } = resultRange(result);
  const list = params.view === "list";

  return (
    <section aria-labelledby="results-title" className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h2 id="results-title" aria-live="polite" className="text-body font-semibold text-navy">
            {t.showing(from, to, result.total)}
          </h2>
          {result.total > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <SortSelect params={params} />
              <ViewToggle params={params} />
            </div>
          )}
        </div>
        <ActiveFilters params={params} categories={categories} />
      </div>

      {result.items.some((w) => w.isDemo) && <DemoNote />}

      {result.items.length === 0 ? (
        <EmptyState filtered={filtered} params={params} />
      ) : (
        <ul
          className={cn(
            "grid gap-4",
            list ? "grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
          )}
        >
          {result.items.map((w) => (
            <li key={w.id} className="grid">
              {list ? <WorkerCard worker={w} layout="list" /> : <WorkerCard worker={w} layout="row" compact />}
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

function EmptyState({ filtered, params }: { filtered: boolean; params: WorkerSearchParams }) {
  const t = BROWSE_TEXT.empty;
  return (
    <div className="flex flex-col items-center gap-4 rounded-card border border-dashed border-border bg-surface px-6 py-14 text-center">
      <IconCircle size="lg">{filtered ? <SearchX /> : <UsersRound />}</IconCircle>
      <h3 className="text-h4">{filtered ? t.noMatchTitle : t.noWorkersTitle}</h3>
      <p className="max-w-md text-muted">{filtered ? t.noMatchText : t.noWorkersText}</p>
      {filtered && (
        <ButtonLink
          href={browseHref({ ...DEFAULT_SEARCH, sort: params.sort, view: params.view })}
          variant="outline"
          size="md"
        >
          {BROWSE_TEXT.filters.clear}
        </ButtonLink>
      )}
    </div>
  );
}

/** Placeholder shown while results stream in. */
export function WorkerResultsSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-6 lg:grid-cols-[16.5rem_1fr] lg:items-start">
      <p className="sr-only" role="status">
        {BROWSE_TEXT.results.loading}
      </p>
      <div aria-hidden="true" className="overflow-hidden rounded-card border border-border bg-surface">
        <div className="h-14 bg-navy" />
        <div className="hidden h-[34rem] animate-pulse bg-surface-muted motion-reduce:animate-none lg:block" />
      </div>
      <div aria-hidden="true" className="flex flex-col gap-5">
        <div className="h-11 w-64 animate-pulse rounded-control bg-surface-muted motion-reduce:animate-none" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="h-36 animate-pulse rounded-card bg-surface-muted motion-reduce:animate-none sm:h-80" />
          ))}
        </ul>
      </div>
    </div>
  );
}
