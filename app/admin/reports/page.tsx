import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { RangePicker } from "@/components/admin/dashboard/range-picker";
import { ExportMenu } from "@/components/admin/reports/export-menu";
import { ReportBody } from "@/components/admin/reports/report-body";
import { ReportFilters } from "@/components/admin/reports/report-filters";
import { PaymentList, RecentReports, WorkerList } from "@/components/admin/reports/report-lists";
import { ControlsSkeleton, ListSkeleton, ReportsHeading, ReportSkeleton, ReportTabs } from "@/components/admin/reports/reports-frame";
import { Card } from "@/components/ui/card";
import { ethiopianToday, readPeriod } from "@/lib/admin-dashboard";
import { exportParams, readReportFilters, reportFilterParams, reportHref } from "@/lib/admin-reports";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import {
  getAdminReport,
  getReportFilterOptions,
  listReportExports,
  listReportPayments,
  listReportWorkers,
  requireAdmin,
} from "@/lib/services/admin";

const t = ADMIN_TEXT.reports;
export const metadata: Metadata = { title: t.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const path = ROUTES.adminReports;

/**
 * Reports and analytics (spec 0015). The controls, the figures, the long list
 * and the earlier exports load apart, so one can fail while the rest works.
 */
export default function AdminReportsPage({ searchParams }: Props) {
  return (
    <>
      <ReportsHeading
        actions={
          <Suspense fallback={<div aria-hidden="true" className="h-11 w-80 max-w-full animate-pulse rounded-control bg-surface motion-reduce:animate-none" />}>
            <Actions searchParams={searchParams} />
          </Suspense>
        }
      />
      <Suspense fallback={<ControlsSkeleton />}>
        <Controls searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<ReportSkeleton />}>
        <Figures searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <List searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** The permission comes first: reading the session also makes the clock readable. */
async function readPage(searchParams: Props["searchParams"]) {
  const [sp] = await Promise.all([searchParams, requireAdmin(path, "finance")]);
  const today = ethiopianToday(new Date());
  return { today, period: readPeriod(sp, today), filters: readReportFilters(sp) };
}

async function Actions({ searchParams }: Props) {
  const { today, period, filters } = await readPage(searchParams);
  return (
    <>
      <RangePicker period={period} today={today} path={path} keep={reportFilterParams({ ...filters, page: 1 })} />
      <ExportMenu params={exportParams(period, filters)} />
    </>
  );
}

async function Controls({ searchParams }: Props) {
  const { period, filters } = await readPage(searchParams);
  const options = await getReportFilterOptions();
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <ReportTabs path={path} period={period} filters={filters} />
      {options ? (
        <Card padding="md">
          <ReportFilters path={path} period={period} filters={filters} options={options} />
        </Card>
      ) : (
        <ListError title={ADMIN_TEXT.errors.loadTitle} text={t.filters.error} />
      )}
    </div>
  );
}

async function Figures({ searchParams }: Props) {
  const { period, filters } = await readPage(searchParams);
  const report = await getAdminReport(period, filters);
  if (!report) return <ListError title={t.errors.report} text={ADMIN_TEXT.errors.loadText} />;
  return (
    <ReportBody
      report={report}
      period={period}
      filters={filters}
      path={path}
      recent={
        <Suspense fallback={<ListSkeleton />}>
          <Recent />
        </Suspense>
      }
    />
  );
}

async function Recent() {
  return <RecentReports exports={(await listReportExports(1, 3))?.items ?? null} />;
}

/** The long list of the Workers and Payments reports. The other reports have none. */
async function List({ searchParams }: Props) {
  const { period, filters } = await readPage(searchParams);
  if (filters.report !== "workers" && filters.report !== "payments") return null;
  return (
    <Suspense fallback={<ListSkeleton />}>
      {filters.report === "workers" ? <Workers period={period} filters={filters} /> : <Payments period={period} filters={filters} />}
    </Suspense>
  );
}

type Place = Pick<Awaited<ReturnType<typeof readPage>>, "period" | "filters">;
const listError = <ListError title={t.errors.list} text={ADMIN_TEXT.errors.loadText} />;

async function Workers({ period, filters }: Place) {
  const result = await listReportWorkers(period, filters);
  if (!result) return listError;
  // Past the last page, for example from an old link.
  if (result.total === 0 && filters.page > 1) redirect(reportHref(path, period, filters));
  return <WorkerList result={result} period={period} filters={filters} path={path} />;
}

async function Payments({ period, filters }: Place) {
  const result = await listReportPayments(period, filters);
  if (!result) return listError;
  if (result.total === 0 && filters.page > 1) redirect(reportHref(path, period, filters));
  return <PaymentList result={result} period={period} filters={filters} path={path} />;
}
