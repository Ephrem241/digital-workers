import type { ReactNode } from "react";
import { List, ReceiptText } from "lucide-react";
import { PanelTitle } from "@/components/admin/dashboard/panel";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import type { Page } from "@/lib/account";
import { ADMIN_PAGE_SIZE } from "@/lib/admin";
import type { Period } from "@/lib/admin-dashboard";
import {
  hasPaymentFilters,
  paymentFilterParams,
  paymentsHref,
  readPaymentFilters,
  type AdminPaymentListItem,
  type PaymentFilters,
  type PaymentProvider,
} from "@/lib/admin-payments";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { resultRange } from "@/lib/worker-search";
import { ExportButton } from "./export-button";
import { PaymentPanel } from "./payment-panel";
import { PaymentResults } from "./payment-results";
import { PaymentToolbar } from "./payment-toolbar";

const t = ADMIN_TEXT.payments;

/** `picker` chooses the period of the figures below it. */
export function PaymentsHeading({ picker }: { picker: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-4">
        <ReceiptText aria-hidden="true" className="size-14 shrink-0 text-green max-sm:hidden" />
        <div className="flex flex-col gap-1">
          <h1 className="text-h1">{t.heading}</h1>
          <p className="text-text">{t.text}</p>
        </div>
      </div>
      <div className="shrink-0">{picker}</div>
    </div>
  );
}

/** The table with its filters, and the chosen transaction beside it. */
export function PaymentTable({
  path,
  period,
  filters,
  providers,
  result,
}: {
  path: string;
  period: Period;
  filters: PaymentFilters;
  providers: readonly PaymentProvider[];
  result: Page<AdminPaymentListItem>;
}) {
  const { from, to } = resultRange(result, ADMIN_PAGE_SIZE);
  const chosen = result.items.find((p) => p.id === filters.selected) ?? result.items[0];
  const exported = paymentFilterParams({ ...filters, page: 1, selected: null });
  return (
    <div id="transactions" className={cn("grid scroll-mt-6 gap-5 lg:gap-6", chosen && "xl:grid-cols-[minmax(0,3fr)_minmax(17rem,1fr)]")}>
      <Card role="region" aria-labelledby="transactions-title" className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PanelTitle id="transactions-title" title={t.tableTitle} icon={<List className="text-navy" />} />
          <ExportButton params={exported} disabled={result.total === 0} />
        </div>
        <PaymentToolbar path={path} period={period} filters={filters} providers={providers} />
        {chosen ? (
          <>
            <PaymentResults payments={result.items} selectedId={chosen.id} path={path} period={period} filters={filters} />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p aria-live="polite" className="text-small text-text">
                {t.showing(from, to, result.total)}
              </p>
              <Pagination
                currentPage={result.page}
                totalPages={result.totalPages}
                hrefForPage={(page) => paymentsHref(path, period, filters, { page })}
              />
            </div>
          </>
        ) : (
          <Empty filtered={hasPaymentFilters(filters)} clearHref={paymentsHref(path, period, readPaymentFilters({}))} />
        )}
      </Card>
      {chosen && <PaymentPanel payment={chosen} />}
    </div>
  );
}

function Empty({ filtered, clearHref }: { filtered: boolean; clearHref: string }) {
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <IconCircle tone="navy" size="lg">
        <ReceiptText />
      </IconCircle>
      <div className="flex max-w-md flex-col gap-1">
        <p className="text-h4 text-navy">{filtered ? t.noMatchTitle : t.emptyTitle}</p>
        <p className="text-muted">{filtered ? t.noMatchText : t.emptyText}</p>
      </div>
      {filtered && (
        <ButtonLink href={clearHref} scroll={false} variant="outline" size="md">
          {t.clear}
        </ButtonLink>
      )}
    </div>
  );
}

/** Placeholder shaped like the filters, the rows and the panel. */
export function PaymentTableSkeleton() {
  const line = "rounded-control bg-surface-muted";
  return (
    <div
      role="status"
      aria-label={ADMIN_TEXT.loading}
      className="grid animate-pulse gap-5 motion-reduce:animate-none lg:gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(17rem,1fr)]"
    >
      <Card className="flex flex-col gap-3">
        <div className={`h-13 ${line}`} />
        <div className={`h-13 ${line}`} />
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={`h-14 ${line}`} />
        ))}
      </Card>
      <div className="h-96 rounded-card bg-surface max-xl:hidden" />
    </div>
  );
}
