import Link from "next/link";
import type { ReactNode } from "react";
import { KeyRound, LockKeyhole } from "lucide-react";
import { WorkerAvatar } from "@/components/account/worker-avatar";
import { RefundForm } from "@/components/admin/refund-form";
import { NeedsReviewBadge, PaymentBadge, TestModeBadge } from "@/components/admin/status-badges";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { can, type AdminAccess } from "@/lib/admin-access";
import {
  canCheck,
  canRefund,
  formatDateTime,
  paymentCustomerName,
  type AdminPaymentDetail,
  type PaymentChange,
  type PaymentHistory,
} from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb, SANTIM_PER_BIRR } from "@/lib/pricing";
import { CheckPaymentForm } from "./check-payment-form";
import { SettleIssueForm } from "./settle-issue-form";

const t = ADMIN_TEXT.payments;
const HISTORY_MAX = 100;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col gap-4" role="region" aria-labelledby={id}>
      <h2 id={id} className="text-h4">
        {title}
      </h2>
      {children}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-small text-muted">{label}</dt>
      <dd className="break-words text-text">{children}</dd>
    </div>
  );
}

const linkClass = "font-semibold break-words text-navy underline-offset-4 hover:underline";

/** Everything about one payment, and what an admin can do with it (spec 0014). No phone numbers. */
export function PaymentDetail({
  payment: p,
  history,
  access,
}: {
  payment: AdminPaymentDetail;
  /** null when it could not be loaded. */
  history: PaymentHistory | null;
  access: Pick<AdminAccess, "permissions">;
}) {
  const amount = formatEtb(p.amountSantim);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-h2 break-all">{p.reference}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-h4 font-bold text-navy tabular-nums">{amount}</span>
          <PaymentBadge status={p.status} />
          {p.issue && <NeedsReviewBadge />}
          {p.mode === "test" && <TestModeBadge />}
        </div>
        {p.issue && (
          <Alert tone="warning" title={t.needsReview} size="sm">
            {t.issues[p.issue] ?? t.issueUnknown}
          </Alert>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Transaction payment={p} amount={amount} />
          <People payment={p} access={access} />
          <Purchase payment={p} />
          <History payment={p} changes={history?.changes ?? null} />
          <Events events={history?.events ?? null} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {p.issue && <SettleIssueForm paymentId={p.id} />}
          {p.resolution && <Resolution resolution={p.resolution} />}
          {p.status === "pending" && <CheckPaymentForm paymentId={p.id} enabled={canCheck(p)} />}
          {p.refund ? (
            <RefundRecord refund={p.refund} />
          ) : canRefund(p.status) ? (
            <RefundForm paymentId={p.id} amount={amount} />
          ) : (
            <Section id="refund-title" title={t.refund.title}>
              <p className="text-small text-muted">{t.refund.notRefundable}</p>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function Transaction({ payment: p, amount }: { payment: AdminPaymentDetail; amount: string }) {
  return (
    <Section id="details-title" title={t.details}>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Field label={t.transactionReference}>
          <span className="break-all">{p.reference}</span>
        </Field>
        <Field label={t.providerReference}>
          <span className="break-all">{p.transactionId ?? t.noProviderReference}</span>
        </Field>
        <Field label={t.amount}>
          <span className="font-bold text-navy tabular-nums">{amount}</span>
        </Field>
        <Field label={t.currency}>{p.currency}</Field>
        {p.receivedSantim !== null && (
          <Field label={t.received}>
            {/* The currency is in the issue text: a mismatch may not be ETB. */}
            {(p.issue ?? p.resolution?.issue) === "currency_mismatch"
              ? (p.receivedSantim / SANTIM_PER_BIRR).toFixed(2)
              : formatEtb(p.receivedSantim)}
          </Field>
        )}
        <Field label={t.provider}>{p.providerName}</Field>
        <Field label={t.mode}>{t.modes[p.mode]}</Field>
        <Field label={t.created}>{formatDateTime(p.createdAt)}</Field>
        {p.succeededAt && <Field label={t.succeeded}>{formatDateTime(p.succeededAt)}</Field>}
        {p.refundedAt && <Field label={t.refunded}>{formatDateTime(p.refundedAt)}</Field>}
        <Field label={t.updated}>{formatDateTime(p.updatedAt)}</Field>
      </dl>
    </Section>
  );
}

function People({ payment: p, access }: { payment: AdminPaymentDetail; access: Pick<AdminAccess, "permissions"> }) {
  const customer = paymentCustomerName(p.customer, t.unnamed, t.deletedCustomer);
  const worker = p.worker?.name ?? t.deletedWorker;
  return (
    <Section id="people-title" title={t.people}>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Field label={t.customer}>
          {p.customer && can(access, "customers") ? (
            <Link href={ROUTES.adminCustomer(p.customer.id)} className={linkClass}>
              {customer}
            </Link>
          ) : (
            customer
          )}
          {p.customer?.email && p.customer.email !== customer && (
            <span className="block text-small break-all text-muted">{p.customer.email}</span>
          )}
        </Field>
        <Field label={t.worker}>
          <span className="flex items-center gap-3">
            <WorkerAvatar name={worker} photo={p.worker?.photoKey ?? null} size="ml" />
            <span className="flex min-w-0 flex-col">
              {p.worker && can(access, "workers") ? (
                <Link href={ROUTES.adminWorker(p.worker.id)} className={linkClass}>
                  {worker}
                </Link>
              ) : (
                worker
              )}
              {p.worker && p.workerProfession && <span className="text-small text-muted">{p.workerProfession}</span>}
            </span>
          </span>
        </Field>
      </dl>
    </Section>
  );
}

function Purchase({ payment: p }: { payment: AdminPaymentDetail }) {
  const x = p.purchase;
  const Icon = x?.revokedAt ? LockKeyhole : KeyRound;
  return (
    <Section id="contact-title" title={t.contact}>
      {x ? (
        <>
          <p className="inline-flex items-center gap-1.5 font-semibold text-navy">
            <Icon aria-hidden="true" className={x.revokedAt ? "size-5 text-muted" : "size-5 text-green"} />
            {t.access[x.revokedAt ? "revoked" : "unlocked"]}
          </p>
          <p className="text-small text-muted">
            {x.revokedAt ? t.contactRevoked(formatDateTime(x.revokedAt)) : t.contactUnlocked(formatDateTime(x.createdAt))}
          </p>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Field label={t.purchaseId}>
              <span className="break-all">{x.id}</span>
            </Field>
            <Field label={t.purchaseDate}>{formatDateTime(x.createdAt)}</Field>
          </dl>
        </>
      ) : (
        <p className="text-small text-muted">{t.contactNone}</p>
      )}
    </Section>
  );
}

function changeText(c: PaymentChange): string {
  const status = (s: string) => ADMIN_TEXT.paymentStatuses[s] ?? s;
  const moved = c.oldStatus && c.status && c.oldStatus !== c.status;
  const role = c.actor?.role ? ADMIN_TEXT.roles[c.actor.role] : null;
  const name = c.actor?.name || ADMIN_TEXT.activity.unnamed;
  return [
    moved && ADMIN_TEXT.activity.fromTo(status(c.oldStatus!), status(c.status!)),
    c.actor ? t.history.by(role ? `${name} (${role})` : name) : t.history.system,
  ]
    .filter(Boolean)
    .join(", ");
}

/** When the payment started and every change since, oldest first. */
function History({ payment, changes }: { payment: AdminPaymentDetail; changes: PaymentHistory["changes"] | null }) {
  const h = t.history;
  const rows = [
    { key: "start", at: payment.createdAt, title: h.started, text: null },
    ...(changes ?? []).map((c) => ({
      key: String(c.id),
      at: c.at,
      title: ADMIN_TEXT.activity.kinds[c.kind] ?? c.kind,
      text: changeText(c),
    })),
  ];
  return (
    <Section id="history-title" title={h.title}>
      <ol className="flex flex-col">
        {rows.map((r) => (
          <li key={r.key} className="relative flex flex-col gap-0.5 border-l-2 border-border pb-5 pl-5 last:border-transparent last:pb-0">
            <span aria-hidden="true" className="absolute top-1.5 -left-[7px] size-3 rounded-full bg-green ring-2 ring-surface" />
            <span className="font-semibold text-navy">{r.title}</span>
            {r.text && <span className="text-small break-words text-text">{r.text}</span>}
            <time dateTime={r.at} className="text-small text-muted">
              {formatDateTime(r.at)}
            </time>
          </li>
        ))}
      </ol>
      {changes === null && <p className="text-small text-error">{h.error}</p>}
      {changes && changes.length >= HISTORY_MAX && <p className="text-small text-muted">{h.more}</p>}
    </Section>
  );
}

function Events({ events }: { events: PaymentHistory["events"] | null }) {
  const e = t.events;
  return (
    <Section id="events-title" title={e.title}>
      {events === null ? (
        <p className="text-small text-error">{t.history.error}</p>
      ) : events.length === 0 ? (
        <p className="text-small text-muted">{e.empty}</p>
      ) : (
        <>
          <p className="text-small text-muted">{e.text}</p>
          <ul className="flex flex-col divide-y divide-border">
            {events.map((x) => (
              <li key={x.id} className="flex flex-col gap-0.5 py-3 text-small first:pt-0 last:pb-0">
                <span className="font-semibold break-words text-navy">{x.type ?? e.unnamed}</span>
                <span className="text-text">
                  {x.outcome ? (e.outcomes[x.outcome] ?? x.outcome) : e.processing}
                  {x.errorCode && ` (${x.errorCode})`}
                </span>
                <span className="text-muted">
                  {[formatDateTime(x.receivedAt), e.sources[x.source], x.deliveries > 1 && e.deliveries(x.deliveries)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span className="text-caption break-all text-muted">
                  {e.id}: {x.eventId}
                </span>
              </li>
            ))}
          </ul>
          {events.length >= HISTORY_MAX && <p className="text-small text-muted">{t.history.more}</p>}
        </>
      )}
    </Section>
  );
}

function Resolution({ resolution: r }: { resolution: NonNullable<AdminPaymentDetail["resolution"]> }) {
  return (
    <Section id="settled-title" title={t.settle.settledTitle}>
      <p className="text-small text-text">{t.issues[r.issue] ?? t.issueUnknown}</p>
      <p className="break-words text-navy">{r.note}</p>
      <p className="text-small text-muted">{t.settle.settledBy(formatDateTime(r.at), r.byName)}</p>
    </Section>
  );
}

function RefundRecord({ refund }: { refund: NonNullable<AdminPaymentDetail["refund"]> }) {
  const r = t.refund;
  return (
    <Section id="refund-title" title={r.recordedTitle}>
      <p className="text-small text-muted">{r.recordedOn(formatDateTime(refund.createdAt), refund.recordedByName)}</p>
      <dl className="flex flex-col gap-3">
        <Field label={r.amount}>
          <span className="font-bold text-navy tabular-nums">{formatEtb(refund.amountSantim)}</span>
        </Field>
        <Field label={r.reasonLabel}>{refund.reason}</Field>
        {refund.reference && (
          <Field label={r.referenceLabel}>
            <span className="break-all">{refund.reference}</span>
          </Field>
        )}
      </dl>
      <p className="text-small font-semibold text-navy">{refund.revokedAccess ? r.accessRevoked : r.accessKept}</p>
    </Section>
  );
}
