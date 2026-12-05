import Link from "next/link";
import { KeyRound } from "lucide-react";
import { formatAccountDate } from "@/lib/account";
import type { AdminCustomerPayment } from "@/lib/admin-customers";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { PaymentBadge } from "./status-badges";

/** A customer's payments as a list (no table, so it fits narrow screens). No phone numbers. */
export function CustomerPayments({ payments }: { payments: readonly AdminCustomerPayment[] }) {
  const t = ADMIN_TEXT.customers.payments;
  return (
    <ul className="flex flex-col divide-y divide-border">
      {payments.map((p) => (
        <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            {p.worker ? (
              <Link
                href={ROUTES.adminWorker(p.worker.id)}
                className="self-start font-semibold break-words text-navy underline-offset-4 hover:underline"
              >
                {p.worker.name}
              </Link>
            ) : (
              <span className="font-semibold text-muted">{t.deletedWorker}</span>
            )}
            <p className="text-small text-muted">
              {formatAccountDate(p.createdAt)} · <span className="break-all">{t.reference(p.provider, p.reference)}</span>
            </p>
            {p.unlocked && (
              <p className="inline-flex items-center gap-1 text-small text-navy">
                <KeyRound aria-hidden="true" className="size-4 text-green" />
                {t.unlocked}
              </p>
            )}
            <Link
              href={ROUTES.adminPayment(p.id)}
              className="inline-flex min-h-11 items-center self-start text-small font-semibold text-green underline-offset-4 hover:underline"
            >
              {ADMIN_TEXT.customers.viewPayment}
            </Link>
          </div>
          <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
            <span className="font-bold text-navy tabular-nums">{formatEtb(p.amountSantim)}</span>
            <PaymentBadge status={p.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}
