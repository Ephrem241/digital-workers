import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { BackToReports } from "@/components/admin/back-link";
import { ReportHistory } from "@/components/admin/reports/report-lists";
import { ListSkeleton } from "@/components/admin/reports/reports-frame";
import { pageFromParam } from "@/lib/account";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { getReportFilterOptions, listReportExports, requireAdmin } from "@/lib/services/admin";

const t = ADMIN_TEXT.reports;
export const metadata: Metadata = { title: t.history.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const path = ROUTES.adminReportHistory;

/** Every report that was exported (spec 0015). The files are not kept: a download builds the report again. */
export default function AdminReportHistoryPage({ searchParams }: Props) {
  return (
    <>
      <BackToReports />
      <div className="flex flex-col gap-1">
        <h1 className="text-h2">{t.history.title}</h1>
        <p className="text-text">{t.history.text}</p>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <History searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function History({ searchParams }: Props) {
  const [sp] = await Promise.all([searchParams, requireAdmin(path, "finance")]);
  const page = pageFromParam(sp.page);
  const [result, options] = await Promise.all([listReportExports(page), getReportFilterOptions()]);
  if (!result) return <ListError title={t.errors.list} text={ADMIN_TEXT.errors.loadText} />;
  if (result.total === 0 && page > 1) redirect(path);
  return <ReportHistory result={result} options={options} path={path} />;
}
