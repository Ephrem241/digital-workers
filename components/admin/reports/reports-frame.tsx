import Link from "next/link";
import type { ReactNode } from "react";
import { ChartColumn } from "lucide-react";
import type { Period } from "@/lib/admin-dashboard";
import { reportHref, REPORTS, type ReportFilters } from "@/lib/admin-reports";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.reports;

/** `actions` holds the date range and the export button. */
export function ReportsHeading({ actions }: { actions: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex items-center gap-4">
        <ChartColumn aria-hidden="true" strokeWidth={3} className="size-14 shrink-0 text-green max-sm:hidden" />
        <div className="flex flex-col gap-1">
          <h1 className="text-h1">{t.title}</h1>
          <p className="text-text">{t.text}</p>
        </div>
      </div>
      <div className="flex min-h-11 shrink-0 flex-wrap items-start gap-3">{actions}</div>
    </div>
  );
}

/** The report type. Links, so the address keeps the choice; they scroll in their own bar on phones. */
export function ReportTabs({ path, period, filters }: { path: string; period: Period; filters: ReportFilters }) {
  return (
    <nav aria-label={t.tabsLabel} className="-mx-1 overflow-x-auto px-1 py-1">
      <ul className="flex w-max gap-1 rounded-full border border-border bg-surface p-1 shadow-sm">
        {REPORTS.map((r) => {
          const current = r === filters.report;
          return (
            <li key={r}>
              <Link
                href={reportHref(path, period, filters, { report: r })}
                scroll={false}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-full px-4 text-small font-semibold transition-colors pointer-coarse:min-h-11",
                  current ? "bg-green text-white" : "text-navy hover:bg-surface-muted",
                )}
              >
                {t.tabs[r]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const block = "rounded-card bg-surface";
const pulse = "animate-pulse motion-reduce:animate-none";

export function ControlsSkeleton() {
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-5", pulse)}>
      <div className="h-11 w-full max-w-xl rounded-full bg-surface" />
      <div className={`h-20 ${block}`} />
    </div>
  );
}

/** Shaped like a report: cards, then a chart beside a panel. */
export function ReportSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className={cn("flex flex-col gap-5 lg:gap-6", pulse)}>
      <div className="grid grid-cols-1 gap-4 min-[30rem]:grid-cols-2 lg:grid-cols-3 lg:gap-5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`h-32 ${block}`} />
        ))}
      </div>
      <div className="grid gap-5 lg:gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <div className={`h-112 ${block}`} />
        <div className={`h-72 xl:h-112 ${block}`} />
      </div>
    </div>
  );
}

export function ListSkeleton() {
  return <div role="status" aria-label={ADMIN_TEXT.loading} className={cn("h-96", block, pulse)} />;
}
