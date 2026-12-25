import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { AuditFigures, AuditFiguresSkeleton } from "@/components/admin/audit/audit-figures";
import { AuditHeading, AuditTable, AuditTableSkeleton } from "@/components/admin/audit/audit-view";
import { pageFromParam } from "@/lib/account";
import { auditHref, readAuditFilters } from "@/lib/admin-audit";
import { ethiopianToday } from "@/lib/admin-dashboard";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";
import { getAuditOverview, listAuditEvents } from "@/lib/services/admin-audit";

export const metadata: Metadata = { title: ADMIN_TEXT.auditLog.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const path = ROUTES.adminAuditLog;

/**
 * Open to every admin role; the database returns only the areas each one may
 * see (spec 0017). The figures and the table load apart, so one can fail
 * while the other still works.
 */
export default function AdminAuditLogPage({ searchParams }: Props) {
  return (
    <>
      <AuditHeading />
      <Suspense fallback={<AuditFiguresSkeleton />}>
        <Figures searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<AuditTableSkeleton />}>
        <Table searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** The permission comes first: reading the session also makes the clock readable. */
async function readPage(searchParams: Props["searchParams"]) {
  const [sp, { access }] = await Promise.all([searchParams, requireAdmin(path, null)]);
  return { access, filters: readAuditFilters(sp, ethiopianToday(new Date())), page: pageFromParam(sp.page) };
}

async function Figures({ searchParams }: Props) {
  const { filters } = await readPage(searchParams);
  const overview = await getAuditOverview(filters);
  if (!overview) return <ListError title={ADMIN_TEXT.auditLog.figures.error} text={ADMIN_TEXT.errors.loadText} />;
  return <AuditFigures overview={overview} from={filters.from} to={filters.to} />;
}

async function Table({ searchParams }: Props) {
  const { access, filters, page } = await readPage(searchParams);
  const result = await listAuditEvents(filters, page);
  // Past the last page.
  if (result?.total === 0 && page > 1) redirect(auditHref(path, filters));
  return (
    <>
      <AuditTable result={result} filters={filters} access={access} path={path} />
      {!result && <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />}
    </>
  );
}
