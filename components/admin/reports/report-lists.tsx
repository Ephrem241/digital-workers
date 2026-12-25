import Link from "next/link";
import { CreditCard, FileText, SearchX, UsersRound } from "lucide-react";
import { WorkerAvatar } from "@/components/account/worker-avatar";
import { Panel, PanelEmpty } from "@/components/admin/dashboard/panel";
import { PaymentBadge } from "@/components/admin/status-badges";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import type { Page } from "@/lib/account";
import { ADMIN_PAGE_SIZE } from "@/lib/admin";
import { periodLabel, type Period } from "@/lib/admin-dashboard";
import { formatDateTime } from "@/lib/admin-payments";
import { filterLabels, paymentTable, workerTable } from "@/lib/admin-report-tables";
import {
  exportParams,
  hasReportFilters,
  NO_REPORT_FILTERS,
  reportHref,
  type PaymentLine,
  type ReportExport,
  type ReportFilterOptions,
  type ReportFilters,
  type WorkerLine,
} from "@/lib/admin-reports";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { resultRange } from "@/lib/worker-search";
import { DownloadReport } from "./export-menu";
import { ReportTable } from "./report-table";

const t = ADMIN_TEXT.reports;
type Place = { period: Period; filters: ReportFilters; path: string };

function Pager({ result, hrefForPage }: { result: Page<unknown>; hrefForPage: (page: number) => string }) {
  const { from, to } = resultRange(result, ADMIN_PAGE_SIZE);
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <p aria-live="polite" className="text-small text-text">{t.showing(from, to, result.total)}</p>
      <Pagination currentPage={result.page} totalPages={result.totalPages} hrefForPage={hrefForPage} />
    </div>
  );
}

function NoRows({ period, filters, path }: Place) {
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center">
      <IconCircle tone="navy" size="lg">
        <SearchX />
      </IconCircle>
      <div className="flex max-w-md flex-col gap-1">
        <p className="text-h4 text-navy">{t.noRows.title}</p>
        <p className="text-muted">{t.noRows.text}</p>
      </div>
      {hasReportFilters(filters) && (
        <ButtonLink href={reportHref(path, period, filters, NO_REPORT_FILTERS)} scroll={false} variant="outline" size="md">
          {t.filters.clear}
        </ButtonLink>
      )}
    </div>
  );
}

/** Every worker with activity in the period, a page at a time. */
export function WorkerList({ result, ...place }: Place & { result: Page<WorkerLine> }) {
  const { items } = result;
  return (
    <Panel id="workers-title" title={t.tables.workers} icon={<UsersRound className="text-green" />}>
      {items.length === 0 ? (
        <NoRows {...place} />
      ) : (
        <>
          <ReportTable
            table={workerTable(items)}
            caption={t.tables.workers}
            wide
            cell={(row, key, text) =>
              key === "worker" ? (
                <span className="flex items-center gap-2">
                  <WorkerAvatar name={text} photo={items[row].photoKey} size="sm" />
                  <span className="min-w-0 break-words">{text}</span>
                </span>
              ) : null
            }
          />
          <Pager result={result} hrefForPage={(page) => reportHref(place.path, place.period, place.filters, { page })} />
        </>
      )}
    </Panel>
  );
}

/** The live payments started in the period. Each opens its transaction. */
export function PaymentList({ result, ...place }: Place & { result: Page<PaymentLine> }) {
  const { items } = result;
  return (
    <Panel id="payments-title" title={t.tables.transactions} icon={<CreditCard className="text-navy" />}>
      {items.length === 0 ? (
        <NoRows {...place} />
      ) : (
        <>
          <ReportTable
            table={paymentTable(items)}
            caption={t.tables.transactions}
            wide
            cell={(row, key, text) => {
              if (key === "status") return <PaymentBadge status={items[row].status} />;
              if (key !== "reference") return null;
              return (
                <Link
                  href={ROUTES.adminPayment(items[row].id)}
                  aria-label={t.viewPayment(text)}
                  className="relative break-all text-green-700 underline-offset-4 before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:underline"
                >
                  {text}
                </Link>
              );
            }}
          />
          <Pager result={result} hrefForPage={(page) => reportHref(place.path, place.period, place.filters, { page })} />
        </>
      )}
    </Panel>
  );
}

/* Earlier exports -------------------------------------------------------------- */

function download(x: ReportExport) {
  const label = t.history.downloadLabel(t.names[x.filters.report], periodLabel(x.period), t.export.formats[x.format]);
  return <DownloadReport params={{ ...exportParams(x.period, x.filters), format: x.format }} label={label} />;
}

/** The last exports, on the overview. null when they could not be loaded. */
export function RecentReports({ exports }: { exports: readonly ReportExport[] | null }) {
  const r = t.recent;
  return (
    <Panel id="recent-title" title={r.title} icon={<FileText className="text-navy" />} link={{ href: ROUTES.adminReportHistory, text: r.viewAll, label: r.viewAllLabel }}>
      {!exports ? (
        <PanelEmpty>{t.errors.list}</PanelEmpty>
      ) : exports.length === 0 ? (
        <PanelEmpty>{r.empty}</PanelEmpty>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {exports.map((x) => (
            <li key={x.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <FileText aria-hidden="true" className="size-6 shrink-0 text-green" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-small font-semibold break-words text-navy">{t.names[x.filters.report]}</span>
                <span className="text-caption text-text">
                  {formatDateTime(x.at)} · {t.export.formats[x.format]}
                </span>
              </div>
              {download(x)}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Every export, with who made it and what it covered. */
export function ReportHistory({ result, options, path }: { result: Page<ReportExport>; options: ReportFilterOptions | null; path: string }) {
  const h = t.history;
  if (result.items.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-4 py-10 text-center">
        <IconCircle tone="navy" size="lg">
          <FileText />
        </IconCircle>
        <div className="flex max-w-md flex-col gap-1">
          <p className="text-h4 text-navy">{t.recent.empty}</p>
          <p className="text-muted">{h.emptyText}</p>
        </div>
      </Card>
    );
  }
  const rows = result.items.map((x) => ({
    x,
    name: t.names[x.filters.report],
    period: periodLabel(x.period),
    filters: filterLabels(x.filters, options).map((f) => `${f.label}: ${f.value}`).join(", ") || h.noFilters,
    format: t.export.formats[x.format],
    at: formatDateTime(x.at),
    by: x.by ?? h.deletedAdmin,
  }));
  return (
    <Card className="flex min-w-0 flex-col gap-4">
      <Alert tone="info" size="sm">{h.note}</Alert>
      <div className="@container">
        <table className="w-full text-small text-text @max-[46rem]:hidden">
          <caption className="sr-only">{h.title}</caption>
          <thead className="bg-navy-50 text-left text-navy [&_th]:px-3 [&_th]:py-2.5 [&_th]:font-semibold">
            <tr>
              {Object.entries(h.columns).map(([key, label]) => (
                <th key={key} scope="col" className="first:rounded-l-lg last:rounded-r-lg last:text-right">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.x.id} className="[&>*]:border-b [&>*]:border-border [&>*]:px-3 [&>*]:py-2.5 [&>*]:text-left last:[&>*]:border-b-0">
                <th scope="row" className="font-semibold text-navy">{r.name}</th>
                <td>{r.period}</td>
                <td className="break-words">{r.filters}</td>
                <td>{r.format}</td>
                <td>{r.at}</td>
                <td className="break-words">{r.by}</td>
                <td>{download(r.x)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="flex flex-col gap-3 @min-[46rem]:hidden">
          {rows.map((r) => (
            <li key={r.x.id} className="flex min-w-0 flex-col gap-2 rounded-card border border-border p-4 text-small text-text">
              <span className="font-semibold text-navy">
                {r.name} · {r.format}
              </span>
              <span>{r.period}</span>
              <span className="break-words">
                {h.columns.filters}: {r.filters}
              </span>
              <div className="flex items-end justify-between gap-3">
                <span className="min-w-0 break-words text-muted">
                  {r.at}, {r.by}
                </span>
                {download(r.x)}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <Pager result={result} hrefForPage={(page) => (page > 1 ? `${path}?page=${page}` : path)} />
    </Card>
  );
}
