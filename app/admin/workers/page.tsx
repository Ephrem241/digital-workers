import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { WorkersHeading, WorkersSkeleton, WorkersView } from "@/components/admin/workers/workers-view";
import { readWorkerFilters, workersHref, type AdminWorkerFilters } from "@/lib/admin-workers";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import {
  getAdminWorkerCounts,
  listAdminCategories,
  listAdminWorkerLocations,
  listAdminWorkers,
} from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.workers.title };

type SearchParams = Record<string, string | string[] | undefined>;

export default function AdminWorkersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <>
      <WorkersHeading />
      <Suspense fallback={<WorkersSkeleton />}>
        {searchParams.then((sp) => (
          <WorkersContent filters={readWorkerFilters(sp)} />
        ))}
      </Suspense>
    </>
  );
}

async function WorkersContent({ filters }: { filters: AdminWorkerFilters }) {
  const [categories, locations, counts, result] = await Promise.all([
    listAdminCategories(),
    listAdminWorkerLocations(),
    getAdminWorkerCounts(),
    listAdminWorkers(filters),
  ]);
  if (!categories || !locations || !counts || !result) {
    return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  }
  // Past the last page, for example after its only worker left the filter.
  if (result.total === 0 && filters.page > 1) redirect(workersHref(ROUTES.adminWorkers, filters, { page: 1 }));

  return (
    <WorkersView
      path={ROUTES.adminWorkers}
      filters={filters}
      counts={counts}
      categories={categories}
      locations={locations}
      result={result}
    />
  );
}
