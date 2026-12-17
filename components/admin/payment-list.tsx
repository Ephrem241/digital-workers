import Link from "next/link";
import { ChevronRight, KeyRound, LockKeyhole } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatAccountDate } from "@/lib/account";
import { paymentCustomerName, type AdminPaymentListItem, type PaymentAccess } from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { NeedsReviewBadge, PaymentBadge } from "./status-badges";

/** What the payment did for access, as an icon plus text (never colour alone). */
export function PaymentAccessNote({ access }: { access: PaymentAccess }) {
  const t = ADMIN_TEXT.payments.access;
  if (access === "none") return <p className="text-small text-muted">{t.none}</p>;
  const Icon = access === "unlocked" ? KeyRound : LockKeyhole;
  return (
    <p className="inline-flex items-center gap-1 text-small text-navy">
      <Icon aria-hidden="true" className={access === "unlocked" ? "size-4 text-green" : "size-4 text-muted"} />
      {t[access]}
    </p>
  );
}

/** Payments as cards rather than a table, so the list fits a 375px screen. No phone numbers. */
export function PaymentList({ payments }: { payments: readonly AdminPaymentListItem[] }) {
  const t = ADMIN_TEXT.payments;
  return (
    <ul className="flex flex-col gap-3">
      {payments.map((p) => {
        const worker = p.worker?.name ?? t.deletedWorker;
        const amount = formatEtb(p.amountSantim);
        return (
          <li key={p.id}>
            <Card padding="md" className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 flex-col gap-1.5">
                <Link
                  href={ROUTES.adminPayment(p.id)}
                  aria-label={t.view(worker, amount)}
                  className="inline-flex items-center gap-1 self-start font-semibold break-words text-navy underline-offset-4 hover:underline"
                >
                  {worker}
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
                </Link>
                <p className="text-small break-all text-text">
                  {paymentCustomerName(p.customer, t.unnamed, t.deletedCustomer)}
                </p>
                <p className="text-small text-muted">
                  {formatAccountDate(p.createdAt)} · <span className="break-all">{t.reference(p.provider, p.reference)}</span>
                </p>
                <PaymentAccessNote access={p.access} />
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3 md:flex-col md:items-end md:gap-1.5">
                <span className="font-bold text-navy tabular-nums">{amount}</span>
                <PaymentBadge status={p.status} />
                {p.issue && <NeedsReviewBadge />}
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
