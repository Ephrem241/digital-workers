import { formatAccountDate, type PurchaseRecord } from "@/lib/account";
import { ACCOUNT_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { PurchaseDetailsLink, PurchaseHistory, PurchaseStatusBadge } from "./purchase-history";
import { WorkerAvatar } from "./worker-avatar";

/**
 * The newest payments: a table from md up, the stacked purchase cards below
 * (no sideways scrolling at 375px). Always newest first, so the Date header
 * has no sort control.
 */
export function RecentPurchaseTable({ purchases }: { purchases: readonly PurchaseRecord[] }) {
  const t = ACCOUNT_TEXT.purchaseTable;
  const p = ACCOUNT_TEXT.purchases;
  const th = "px-3 py-2.5 text-left text-small font-semibold text-navy first:rounded-l-lg last:rounded-r-lg";
  return (
    <>
      <div className="md:hidden">
        <PurchaseHistory purchases={purchases} />
      </div>
      <table className="hidden w-full border-separate border-spacing-0 md:table">
        <caption className="sr-only">{t.caption}</caption>
        <thead>
          <tr className="bg-surface-muted">
            <th scope="col" className={th}>{p.date}</th>
            <th scope="col" className={th}>{t.worker}</th>
            <th scope="col" className={th}>{t.profession}</th>
            <th scope="col" className={th}>{p.amount}</th>
            <th scope="col" className={th}>{t.status}</th>
            <th scope="col" className={th}>{t.action}</th>
          </tr>
        </thead>
        <tbody>
          {purchases.map((row) => {
            const name = row.worker?.displayName ?? p.removedWorker;
            return (
              <tr key={row.paymentId} className="text-small text-text [&>td]:border-b [&>td]:border-border [&>td]:px-3 [&>td]:py-3 last:[&>td]:border-b-0">
                <td className="font-medium whitespace-nowrap text-navy">{formatAccountDate(row.createdAt)}</td>
                <td>
                  <span className="flex items-center gap-2.5">
                    <WorkerAvatar name={name} photo={row.worker?.photo ?? null} size="sm" />
                    <span className="break-words">{name}</span>
                  </span>
                </td>
                <td>{row.worker?.profession ?? ""}</td>
                <td className="font-semibold whitespace-nowrap text-navy tabular-nums">{formatEtb(row.amountSantim)}</td>
                <td>
                  <PurchaseStatusBadge status={row.status} />
                </td>
                <td>
                  <PurchaseDetailsLink purchase={row} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
