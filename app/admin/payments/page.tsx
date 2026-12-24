import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { RangePicker } from "@/components/admin/dashboard/range-picker";
import { PaymentFigures, PaymentFiguresSkeleton } from "@/components/admin/payments/payment-figures";
import { PaymentsHeading, PaymentTable, PaymentTableSkeleton } from "@/components/admin/payments/payments-view";
import { ethiopianToday, readPeriod } from "@/lib/admin-dashboard";
import { paymentFilterParams, paymentsHref, readPaymentFilters } from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { getPaymentAnalytics, listAdminPayments, listPaymentProviders, requireAdmin } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.payments.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const path = ROUTES.adminPayments;

/**
 * Transactions and payment management (spec 0014). The figures and the table
 * load apart, so one can fail while the other still works.
 */
export default function AdminPaymentsPage({ searchParams }: Props) {
  return (
    <>
      <PaymentsHeading
        picker={
          <Suspense fallback={<div aria-hidden="true" className="h-11 w-48 animate-pulse rounded-control bg-surface motion-reduce:animate-none" />}>
            <Range searchParams={searchParams} />
          </Suspense>
        }
      />
      <Suspense fallback={<PaymentFiguresSkeleton />}>
        <Figures searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<PaymentTableSkeleton />}>
        <Table searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** The permission comes first: reading the session also makes the clock readable. */
async function readPage(searchParams: Props["searchParams"]) {
  const [sp] = await Promise.all([searchParams, requireAdmin(path, "finance")]);
  const today = ethiopianToday(new Date());
  return { today, period: readPeriod(sp, today), filters: readPaymentFilters(sp) };
}

async function Range({ searchParams }: Props) {
  const { today, period, filters } = await readPage(searchParams);
  return <RangePicker period={period} today={today} path={path} keep={paymentFilterParams(filters)} />;
}

async function Figures({ searchParams }: Props) {
  const { period, filters } = await readPage(searchParams);
  const analytics = await getPaymentAnalytics(period);
  const t = ADMIN_TEXT.payments;
  if (!analytics) return <ListError title={t.figuresError} text={t.figuresErrorText} />;
  return <PaymentFigures analytics={analytics} period={period} filters={filters} path={path} />;
}

async function Table({ searchParams }: Props) {
  const { period, filters } = await readPage(searchParams);
  const [result, providers] = await Promise.all([listAdminPayments(filters), listPaymentProviders()]);
  if (!result) return <ListError title={ADMIN_TEXT.payments.tableError} text={ADMIN_TEXT.errors.loadText} />;
  // Past the last page, for example after a payment left the filter.
  if (result.total === 0 && filters.page > 1) redirect(paymentsHref(path, period, filters, { page: 1 }));
  return <PaymentTable path={path} period={period} filters={filters} providers={providers ?? []} result={result} />;
}
