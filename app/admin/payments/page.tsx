import type { Metadata } from "next";
import { Suspense } from "react";
import { Receipt } from "lucide-react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { PaymentFilters } from "@/components/admin/payment-filters";
import { PaymentList } from "@/components/admin/payment-list";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import { pageFromParam, type PaymentStatus } from "@/lib/account";
import { searchFromParam } from "@/lib/admin";
import { paymentStatusFromParam } from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { listAdminPayments } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.payments.title };

type SearchParams = Record<string, string | string[] | undefined>;

export default function AdminPaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const t = ADMIN_TEXT.payments;
  return (
    <>
      <div className="flex max-w-2xl flex-col gap-2">
        <h1 className="text-h2">{t.title}</h1>
        <p className="text-muted">{t.text}</p>
      </div>
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={4} /></div>}>
        {searchParams.then((sp) => (
          <PaymentsContent
            page={pageFromParam(sp.page)}
            search={searchFromParam(sp.q)}
            status={paymentStatusFromParam(sp.status)}
          />
        ))}
      </Suspense>
    </>
  );
}

function hrefFor(params: { page: number; search: string; status: PaymentStatus | null }) {
  const q = new URLSearchParams();
  if (params.search) q.set("q", params.search);
  if (params.status) q.set("status", params.status);
  if (params.page > 1) q.set("page", String(params.page));
  const s = q.toString();
  return s ? `${ROUTES.adminPayments}?${s}` : ROUTES.adminPayments;
}

async function PaymentsContent(props: { page: number; search: string; status: PaymentStatus | null }) {
  const t = ADMIN_TEXT.payments;
  const result = await listAdminPayments(props);
  if (!result) return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;

  const filtered = Boolean(props.search || props.status);

  return (
    <div className="flex flex-col gap-6">
      <PaymentFilters search={props.search} status={props.status} />
      {result.total === 0 ? (
        <Card className="flex flex-col items-start gap-4">
          <IconCircle tone="navy">
            <Receipt />
          </IconCircle>
          <div className="flex flex-col gap-1">
            <p className="text-h4 text-navy">{filtered ? t.noMatchTitle : t.emptyTitle}</p>
            <p className="text-muted">{filtered ? t.noMatchText : t.emptyText}</p>
          </div>
        </Card>
      ) : (
        <>
          <p className="text-small text-muted" aria-live="polite">
            {t.count(result.total)} · Page {result.page} of {result.totalPages}
          </p>
          <PaymentList payments={result.items} />
          <Pagination
            currentPage={result.page}
            totalPages={result.totalPages}
            hrefForPage={(page) => hrefFor({ ...props, page })}
          />
        </>
      )}
    </div>
  );
}
