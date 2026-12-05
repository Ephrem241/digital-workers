import type { ReactNode } from "react";
import Link from "next/link";
import { CircleCheck, CircleX, Clock, Undo2, Ban } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatAccountDate, type PaymentStatus, type PurchaseRecord } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";

const STATUS_STYLE: Record<PaymentStatus, { tone: BadgeTone; icon: ReactNode }> = {
  pending: { tone: "warning", icon: <Clock /> },
  succeeded: { tone: "success", icon: <CircleCheck /> },
  failed: { tone: "error", icon: <CircleX /> },
  cancelled: { tone: "neutral", icon: <Ban /> },
  refunded: { tone: "info", icon: <Undo2 /> },
};

/**
 * The customer's payments, newest first. A list of cards rather than a table
 * so it fits a 375px screen without sideways scrolling. Status is a text
 * label with an icon, never colour alone.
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
  const style = STATUS_STYLE[p.status];

  return (
    <Card padding="md" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold break-words text-navy">
          {p.worker?.isListed ? (
            <Link href={ROUTES.worker(p.worker.id)} className="underline-offset-4 hover:underline">
              {p.worker.displayName}
            </Link>
          ) : (
            (p.worker?.displayName ?? t.removedWorker)
          )}
          {p.worker?.profession && (
            <span className="font-normal text-muted"> · {p.worker.profession}</span>
          )}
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
      <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end sm:gap-1.5">
        <p className="text-body font-bold text-navy tabular-nums">
          <span className="sr-only">{t.amount}: </span>
          {formatEtb(p.amountSantim)}
        </p>
        <Badge tone={style.tone} icon={style.icon}>
          {t.statuses[p.status]}
        </Badge>
      </div>
    </Card>
  );
}
