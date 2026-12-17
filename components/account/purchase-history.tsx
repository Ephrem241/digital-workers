import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Ban, CircleCheck, CircleX, Clock, Undo2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatAccountDate, type PaymentStatus, type PurchaseRecord } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { WorkerAvatar } from "./worker-avatar";

const STATUS_STYLE: Record<PaymentStatus, { tone: BadgeTone; icon: ReactNode }> = {
  pending: { tone: "warning", icon: <Clock /> },
  succeeded: { tone: "success", icon: <CircleCheck /> },
  failed: { tone: "error", icon: <CircleX /> },
  cancelled: { tone: "neutral", icon: <Ban /> },
  refunded: { tone: "info", icon: <Undo2 /> },
};

/** A payment status: text label with an icon, never colour alone. */
export function PurchaseStatusBadge({ status }: { status: PaymentStatus }) {
  const style = STATUS_STYLE[status];
  return (
    <Badge tone={style.tone} icon={style.icon}>
      {ACCOUNT_TEXT.purchases.statuses[status]}
    </Badge>
  );
}

/** "View Details →" for one payment. An open payment goes to its status page. */
export function PurchaseDetailsLink({ purchase: p }: { purchase: PurchaseRecord }) {
  const t = ACCOUNT_TEXT.purchaseTable;
  const name = p.worker?.displayName ?? ACCOUNT_TEXT.purchases.removedWorker;
  return (
    <Link
      href={p.status === "pending" ? ROUTES.checkoutResult(p.paymentId) : ROUTES.accountPurchase(p.paymentId)}
      aria-label={t.viewDetailsOf(name, formatAccountDate(p.createdAt))}
      className="relative inline-flex items-center gap-1.5 text-small font-semibold whitespace-nowrap text-green-700 before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:underline"
    >
      {t.viewDetails}
      <ArrowRight aria-hidden="true" className="size-4" />
    </Link>
  );
}

/**
 * The customer's payments, newest first. A list of cards rather than a table
 * so it fits a 375px screen without sideways scrolling.
 */
export function PurchaseHistory({ purchases }: { purchases: readonly PurchaseRecord[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {purchases.map((p) => (
        <li key={p.paymentId}>
          <PurchaseRow purchase={p} />
        </li>
      ))}
    </ul>
  );
}

function PurchaseRow({ purchase: p }: { purchase: PurchaseRecord }) {
  const t = ACCOUNT_TEXT.purchases;
  const name = p.worker?.displayName ?? t.removedWorker;

  return (
    <Card padding="md" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <WorkerAvatar name={name} photo={p.worker?.photo ?? null} size="sm" className="size-11" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-semibold break-words text-navy">
            {p.worker?.isListed ? (
              <Link href={ROUTES.worker(p.worker.id)} className="underline-offset-4 hover:underline">
                {name}
              </Link>
            ) : (
              name
            )}
            {p.worker?.profession && <span className="font-normal text-muted"> · {p.worker.profession}</span>}
          </p>
          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-small text-muted">
            <div className="flex gap-1">
              <dt>{t.date}:</dt>
              <dd>{formatAccountDate(p.createdAt)}</dd>
            </div>
            <div className="flex min-w-0 gap-1">
              <dt>{t.reference}:</dt>
              <dd className="break-all">{p.reference}</dd>
            </div>
          </dl>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:flex-col sm:items-end sm:gap-1.5">
        <p className="text-body font-bold text-navy tabular-nums">
          <span className="sr-only">{t.amount}: </span>
          {formatEtb(p.amountSantim)}
        </p>
        <PurchaseStatusBadge status={p.status} />
        <PurchaseDetailsLink purchase={p} />
      </div>
    </Card>
  );
}
