import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Headset } from "lucide-react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { AccountPageHeading } from "@/components/account/page-heading";
import { RequestForm } from "@/components/account/support/request-form";
import { MyTicketList } from "@/components/account/support/ticket-list";
import { LiveRefresh } from "@/components/live/live-refresh";
import { Card } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { formatAccountDate, pageFromParam } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { listMyPurchases } from "@/lib/services/account";
import { listMyTickets } from "@/lib/services/support";

const t = SUPPORT_TEXT.customer;

export const metadata: Metadata = { title: t.title, robots: { index: false } };

/** How many of the newest payments the form offers. */
const CHOICES = 50;

/** Ask for help and follow earlier requests (spec 0019). The form and the list load apart. */
export default function SupportPage({ searchParams }: PageProps<"/account/support">) {
  return (
    <>
      <AccountPageHeading title={t.title} text={t.text} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card padding="none" className="overflow-hidden" role="region" aria-labelledby="request-title">
          <div className="flex items-center gap-4 bg-green-50 p-5">
            <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-full bg-green-100 text-navy">
              <Headset className="size-9" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id="request-title" className="text-h4">
                {t.form.title}
              </h2>
              <p className="text-small text-text">{t.form.text}</p>
            </div>
          </div>
          <div className="p-4 sm:p-6">
            <Suspense fallback={<div role="status" aria-label={ACCOUNT_TEXT.loading} className="h-120 animate-pulse rounded-control bg-surface-muted motion-reduce:animate-none" />}>
              <Request />
            </Suspense>
          </div>
        </Card>
        <section aria-labelledby="tickets-title" className="flex min-w-0 flex-col gap-4">
          <h2 id="tickets-title" className="border-l-4 border-green pl-3 text-h4">
            {t.list.title}
          </h2>
          <Suspense
            fallback={
              <div aria-busy="true" aria-label={t.list.title}>
                <ListSkeleton />
              </div>
            }
          >
            {searchParams.then((sp) => (
              <Tickets page={pageFromParam(sp.page)} />
            ))}
          </Suspense>
        </section>
      </div>
    </>
  );
}

async function Request() {
  const result = await listMyPurchases(1, CHOICES);
  if (result.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.accountSupport));
  // Without them the form still works; the customer then writes which payment it is.
  const purchases = result.kind === "ok" ? result.page.items : [];
  const gone = ACCOUNT_TEXT.purchases.removedWorker;
  const workers = new Map(
    purchases.flatMap((p) => (p.worker && (p.status === "succeeded" || p.status === "refunded") ? [[p.worker.id, p.worker.displayName]] : [])),
  );
  return (
    <RequestForm
      payments={purchases.map((p) => ({
        value: p.paymentId,
        label: `${formatAccountDate(p.createdAt)} · ${formatEtb(p.amountSantim)} · ${p.worker?.displayName ?? gone} · ${ACCOUNT_TEXT.purchases.statuses[p.status]}`,
      }))}
      workers={[...workers].map(([value, label]) => ({ value, label }))}
    />
  );
}

async function Tickets({ page }: { page: number }) {
  const result = await listMyTickets(page);
  if (result.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.accountSupport));
  if (result.kind !== "ok") return <ListError />;
  if (result.page.total === 0 && page > 1) redirect(ROUTES.accountSupport);
  return (
    <>
      <LiveRefresh topic="support-customer" />
      <MyTicketList tickets={result.page.items} />
      <Pagination currentPage={page} totalPages={result.page.totalPages} hrefForPage={(p) => ROUTES.accountPage(ROUTES.accountSupport, p)} />
    </>
  );
}
