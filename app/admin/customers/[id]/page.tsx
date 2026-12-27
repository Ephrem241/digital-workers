import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Headset } from "lucide-react";
import { Suspense } from "react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { BackToCustomers } from "@/components/admin/back-link";
import { CustomerAccessForm } from "@/components/admin/customer-access-form";
import { CustomerPayments } from "@/components/admin/customer-payments";
import { AccountStatusBadge } from "@/components/admin/status-badges";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { formatAccountDate, pageFromParam } from "@/lib/account";
import { can } from "@/lib/admin-access";
import { customerDisplayName, isCustomerId } from "@/lib/admin-customers";
import { ADMIN_TEXT, ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { getAdminCustomer, listAdminCustomerPayments, requireAdmin } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.customers.detailTitle };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function AdminCustomerPage({ params, searchParams }: Props) {
  return (
    <>
      <BackToCustomers />
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={3} /></div>}>
        {Promise.all([params, searchParams]).then(([{ id }, sp]) => (
          <CustomerContent id={id} page={pageFromParam(sp.page)} />
        ))}
      </Suspense>
    </>
  );
}

async function CustomerContent({ id, page }: { id: string; page: number }) {
  // Profile ids are UUIDs, like worker ids.
  if (!isCustomerId(id)) notFound();

  // Payments need the finance permission; the Admin role sees the rest.
  const { access } = await requireAdmin(ROUTES.adminCustomer(id), "customers");
  const showMoney = can(access, "finance");
  const [customer, payments] = await Promise.all([
    getAdminCustomer(id),
    showMoney ? listAdminCustomerPayments(id, page) : null,
  ]);
  if (customer === null) notFound();
  if (customer === "error" || (showMoney && !payments)) {
    return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  }

  const t = ADMIN_TEXT.customers;
  const name = customerDisplayName(customer, t.unnamed);
  const stats = [
    { label: t.stats.unlocks, value: customer.purchaseCount.toLocaleString("en-US") },
    { label: t.stats.payments, value: customer.paymentCount.toLocaleString("en-US") },
    ...(customer.paidSantim === null ? [] : [{ label: t.stats.paid, value: formatEtb(customer.paidSantim) }]),
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-3">
          <h1 className="text-h2 break-all">{name}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <AccountStatusBadge disabled={customer.disabledAt !== null} />
          </div>
        </div>
        {!customer.deletedAt && (
          <ButtonLink href={ROUTES.adminNewTicketFor(customer.id)} variant="outline" size="md" leadingIcon={<Headset aria-hidden="true" />}>
            {SUPPORT_TEXT.admin.create.openFor}
          </ButtonLink>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-4">
            <dl className="grid gap-4 sm:grid-cols-3">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col gap-1">
                  <dt className="text-small text-muted">{s.label}</dt>
                  <dd className="text-h4 font-bold text-navy tabular-nums">{s.value}</dd>
                </div>
              ))}
            </dl>
            <dl className="grid gap-3 border-t border-border pt-4 text-small sm:grid-cols-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-muted">{t.email}</dt>
                <dd className="break-all text-text">{customer.email || "—"}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted">{t.joinedLabel}</dt>
                <dd className="text-text">{formatAccountDate(customer.createdAt)}</dd>
              </div>
              {customer.deletedAt && (
                <div className="flex flex-col gap-0.5">
                  <dt className="text-muted">{t.deletedLabel}</dt>
                  <dd className="text-text">{formatAccountDate(customer.deletedAt)}</dd>
                </div>
              )}
            </dl>
          </Card>

          {payments && (
          <Card className="flex flex-col gap-4" role="region" aria-labelledby="payments-title">
            <h2 id="payments-title" className="text-h4">
              {t.payments.title}
            </h2>
            {payments.total === 0 ? (
              <p className="text-muted">{t.payments.empty}</p>
            ) : (
              <>
                <CustomerPayments payments={payments.items} />
                <Pagination
                  currentPage={payments.page}
                  totalPages={payments.totalPages}
                  hrefForPage={(p) => ROUTES.accountPage(ROUTES.adminCustomer(id), p)}
                />
              </>
            )}
          </Card>
          )}
        </div>

        <CustomerAccessForm
          customerId={customer.id}
          disabledOn={customer.disabledAt ? formatAccountDate(customer.disabledAt) : undefined}
          disabledBy={customer.disabledByName}
          disabledReason={customer.disabledReason}
        />
      </div>
    </div>
  );
}
