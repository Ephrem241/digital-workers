import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { BackToPayments } from "@/components/admin/back-link";
import { PaymentAccessNote } from "@/components/admin/payment-list";
import { RefundForm } from "@/components/admin/refund-form";
import { NeedsReviewBadge, PaymentBadge } from "@/components/admin/status-badges";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { formatAccountDate } from "@/lib/account";
import { can } from "@/lib/admin-access";
import { canRefund, paymentCustomerName, type AdminPaymentDetail } from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { formatEtb, SANTIM_PER_BIRR } from "@/lib/pricing";
import { getAdminPayment, requireAdmin } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.payments.detailTitle };

type Props = { params: Promise<{ id: string }> };

export default function AdminPaymentPage({ params }: Props) {
  return (
    <>
      <BackToPayments />
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={3} /></div>}>
        {params.then(({ id }) => (
          <PaymentContent id={id} />
        ))}
      </Suspense>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-small text-muted">{label}</dt>
      <dd className="text-text break-words">{children}</dd>
    </div>
  );
}

const linkClass = "font-semibold break-words text-navy underline-offset-4 hover:underline";

async function PaymentContent({ id }: { id: string }) {
  // Payment ids are UUIDs, like worker ids.
  if (!isWorkerUuid(id)) notFound();

  const [{ access }, payment] = await Promise.all([
    requireAdmin(ROUTES.adminPayment(id), "finance"),
    getAdminPayment(id),
  ]);
  if (payment === null) notFound();
  if (payment === "error") return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;

  const t = ADMIN_TEXT.payments;
  const amount = formatEtb(payment.amountSantim);
  const customerName = paymentCustomerName(payment.customer, t.unnamed, t.deletedCustomer);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-h2 break-words">
          {payment.worker?.name ?? t.deletedWorker}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-h4 font-bold text-navy tabular-nums">{amount}</span>
          <PaymentBadge status={payment.status} />
          {payment.issue && <NeedsReviewBadge />}
        </div>
        {payment.issue && (
          <Alert tone="warning" title={t.needsReview} size="sm">
            {t.issues[payment.issue] ?? t.issueUnknown}
          </Alert>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-4" role="region" aria-labelledby="details-title">
            <h2 id="details-title" className="text-h4">
              {t.details}
            </h2>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label={t.customer}>
                {payment.customer && can(access, "customers") ? (
                  <Link href={ROUTES.adminCustomer(payment.customer.id)} className={linkClass}>
                    {customerName}
                  </Link>
                ) : (
                  customerName
                )}
                {payment.customer?.email && payment.customer.email !== customerName && (
                  <span className="block text-small break-all text-muted">{payment.customer.email}</span>
                )}
              </Field>
              <Field label={t.worker}>
                {payment.worker && can(access, "workers") ? (
                  <Link href={ROUTES.adminWorker(payment.worker.id)} className={linkClass}>
                    {payment.worker.name}
                  </Link>
                ) : (
                  (payment.worker?.name ?? t.deletedWorker)
                )}
              </Field>
              <Field label={t.provider}>{payment.provider}</Field>
              <Field label={t.providerReference}>
                <span className="break-all">{payment.reference}</span>
              </Field>
              {payment.receivedSantim !== null && (
                <Field label={t.received}>
                  {/* The currency is in the issue text: a mismatch may not be ETB. */}
                  {payment.issue === "currency_mismatch"
                    ? (payment.receivedSantim / SANTIM_PER_BIRR).toFixed(2)
                    : formatEtb(payment.receivedSantim)}
                </Field>
              )}
              <Field label={t.created}>{formatAccountDate(payment.createdAt)}</Field>
              {payment.succeededAt && <Field label={t.succeeded}>{formatAccountDate(payment.succeededAt)}</Field>}
              {payment.refundedAt && <Field label={t.refunded}>{formatAccountDate(payment.refundedAt)}</Field>}
              <Field label={t.updated}>{formatAccountDate(payment.updatedAt)}</Field>
            </dl>
          </Card>

          <Card className="flex flex-col gap-3" role="region" aria-labelledby="contact-title">
            <h2 id="contact-title" className="text-h4">
              {t.contact}
            </h2>
            <ContactAccess payment={payment} />
          </Card>
        </div>

        {payment.refund ? (
          <RefundRecord refund={payment.refund} />
        ) : canRefund(payment.status) ? (
          <RefundForm paymentId={payment.id} amount={amount} />
        ) : (
          <Card className="flex flex-col gap-2" role="region" aria-labelledby="refund-title">
            <h2 id="refund-title" className="text-h4">
              {t.refund.title}
            </h2>
            <p className="text-small text-muted">{t.refund.notRefundable}</p>
          </Card>
        )}
      </div>
    </div>
  );
}

function ContactAccess({ payment }: { payment: AdminPaymentDetail }) {
  const t = ADMIN_TEXT.payments;
  const purchase = payment.purchase;
  if (!purchase) {
    return (
      <>
        <PaymentAccessNote access="none" />
        <p className="text-small text-muted">{t.contactNone}</p>
      </>
    );
  }
  return (
    <>
      <PaymentAccessNote access={purchase.revokedAt ? "revoked" : "unlocked"} />
      <p className="text-small text-muted">
        {purchase.revokedAt
          ? t.contactRevoked(formatAccountDate(purchase.revokedAt))
          : t.contactUnlocked(formatAccountDate(purchase.createdAt))}
      </p>
    </>
  );
}

function RefundRecord({ refund }: { refund: NonNullable<AdminPaymentDetail["refund"]> }) {
  const t = ADMIN_TEXT.payments.refund;
  return (
    <Card className="flex flex-col gap-4" role="region" aria-labelledby="refund-title">
      <div className="flex flex-col gap-1">
        <h2 id="refund-title" className="text-h4">
          {t.recordedTitle}
        </h2>
        <p className="text-small text-muted">
          {t.recordedOn(formatAccountDate(refund.createdAt), refund.recordedByName)}
        </p>
      </div>
      <dl className="flex flex-col gap-3">
        <Field label={t.amount}>
          <span className="font-bold text-navy tabular-nums">{formatEtb(refund.amountSantim)}</span>
        </Field>
        <Field label={t.reasonLabel}>{refund.reason}</Field>
        {refund.reference && (
          <Field label={t.referenceLabel}>
            <span className="break-all">{refund.reference}</span>
          </Field>
        )}
      </dl>
      <p className="text-small font-semibold text-navy">{refund.revokedAccess ? t.accessRevoked : t.accessKept}</p>
    </Card>
  );
}
