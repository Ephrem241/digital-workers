import { FolderOpen, Plus, UsersRound } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import type { Page } from "@/lib/account";
import { ADMIN_PAGE_SIZE, type AdminCategory, type AdminWorkerListItem } from "@/lib/admin";
import {
  hasWorkerFilters,
  readWorkerFilters,
  workersHref,
  type AdminWorkerFilters,
  type WorkerCounts,
  type WorkerLocation,
} from "@/lib/admin-workers";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { resultRange } from "@/lib/worker-search";
import { WorkerResults } from "./worker-results";
import { WorkerStats } from "./worker-stats";
import { WorkerToolbar } from "./worker-toolbar";

const t = ADMIN_TEXT.workers;

export function WorkersHeading() {
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex items-center gap-4">
        <UsersRound aria-hidden="true" className="size-14 shrink-0 text-green max-sm:hidden" />
        <div className="flex flex-col gap-1">
          <h1 className="text-h1">{t.title}</h1>
          <p className="text-text">{t.text}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-3">
        <ButtonLink
          href={ROUTES.adminCategories}
          variant="outline"
          leadingIcon={<FolderOpen aria-hidden="true" />}
          className="max-sm:flex-1"
        >
          {t.categories}
        </ButtonLink>
        <ButtonLink href={ROUTES.adminNewWorker} leadingIcon={<Plus aria-hidden="true" />} className="max-sm:flex-1">
          {t.add}
        </ButtonLink>
      </div>
    </div>
  );
}

/** Everything under the heading of Worker Management (spec 0011). */
export function WorkersView({
  path,
  filters,
  counts,
  categories,
  locations,
  result,
}: {
  path: string;
  filters: AdminWorkerFilters;
  counts: WorkerCounts;
  categories: readonly AdminCategory[];
  locations: readonly WorkerLocation[];
  result: Page<AdminWorkerListItem>;
}) {
  const { from, to } = resultRange(result, ADMIN_PAGE_SIZE);
  return (
    <div className="flex flex-col gap-6">
      <WorkerStats counts={counts} />
      <WorkerToolbar path={path} filters={filters} counts={counts} categories={categories} locations={locations} />
      {result.total === 0 ? (
        <Empty path={path} filters={filters} />
      ) : (
        <>
          <WorkerResults key={workersHref(path, filters)} workers={result.items} view={filters.view} />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p aria-live="polite" className="text-small text-text">
              {t.showing(from, to, result.total)}
            </p>
            <Pagination
              currentPage={result.page}
              totalPages={result.totalPages}
              hrefForPage={(page) => workersHref(path, filters, { page })}
            />
          </div>
        </>
      )}
    </div>
  );
}

function Empty({ path, filters }: { path: string; filters: AdminWorkerFilters }) {
  const filtered = hasWorkerFilters(filters);
  return (
    <Card className="flex flex-col items-center gap-4 py-12! text-center">
      <IconCircle tone="navy" size="lg">
        <UsersRound />
      </IconCircle>
      <div className="flex max-w-md flex-col gap-1">
        <p className="text-h4 text-navy">{filtered ? t.noMatchTitle : t.emptyTitle}</p>
        <p className="text-muted">{filtered ? t.noMatchText : t.emptyText}</p>
      </div>
      {filtered ? (
        <ButtonLink
          href={workersHref(path, readWorkerFilters({}), { view: filters.view })}
          scroll={false}
          variant="outline"
          size="md"
        >
          {t.clear}
        </ButtonLink>
      ) : (
        <ButtonLink href={ROUTES.adminNewWorker} size="md" leadingIcon={<Plus aria-hidden="true" />}>
          {t.add}
        </ButtonLink>
      )}
    </Card>
  );
}

const block = "rounded-card bg-surface-muted";

/** Placeholder shaped like the totals, the toolbar and the rows. */
export function WorkersSkeleton() {
  return (
    <div
      role="status"
      aria-label={ADMIN_TEXT.loading}
      className="flex animate-pulse flex-col gap-6 motion-reduce:animate-none"
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={cn("h-22", block, i === 0 && "max-md:col-span-2")} />
        ))}
      </div>
      <div className="flex flex-col gap-4">
        <div className={cn("h-13", block)} />
        <div className={cn("h-13", block)} />
      </div>
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={cn("h-18", block)} />
        ))}
      </div>
    </div>
  );
}
