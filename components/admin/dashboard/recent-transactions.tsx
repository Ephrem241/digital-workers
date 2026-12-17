import Link from "next/link";
import { CreditCard } from "lucide-react";
import { NeedsReviewBadge, PaymentBadge } from "@/components/admin/status-badges";
import { formatAccountDate } from "@/lib/account";
import type { AdminDashboard } from "@/lib/admin-dashboard";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { Panel, PanelEmpty } from "./panel";

type Transaction = NonNullable<AdminDashboard["transactions"]>[number];

const t = ADMIN_TEXT.dashboard.transactions;
const th = "px-3 py-2.5 text-left text-small font-semibold text-navy first:rounded-l-lg last:rounded-r-lg";

function Status({ payment }: { payment: Transaction }) {
  return (
    <span className="flex flex-wrap gap-2">
      <PaymentBadge status={payment.status} />
      {payment.needsReview && <NeedsReviewBadge />}
    </span>
  );
}

/** The newest payments: a table from md up, stacked rows below. No phone numbers. */
export function RecentTransactions({ transactions }: { transactions: readonly Transaction[] }) {
  const rows = transactions.map((payment) => {
    const worker = payment.workerName ?? t.deletedWorker;
    const amount = formatEtb(payment.amountSantim);
    return {
      payment,
      amount,
      customer: payment.customerName || t.noCustomer,
      date: formatAccountDate(payment.createdAt),
      link: (
        <Link
          href={ROUTES.adminPayment(payment.id)}
          aria-label={t.view(worker, amount)}
          className="font-semibold break-words text-navy underline-offset-4 hover:underline"
        >
          {worker}
        </Link>
      ),
    };
  });

  return (
    <Panel
      id="transactions-title"
      title={t.title}
      icon={<CreditCard className="text-navy" />}
      link={{ href: ROUTES.adminPayments, text: t.viewAll, label: t.viewAllLabel }}
    >
      {rows.length === 0 ? (
        <PanelEmpty>{t.empty}</PanelEmpty>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-border md:hidden">
            {rows.map((r) => (
              <li key={r.payment.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0">{r.link}</span>
                  <span className="shrink-0 font-bold text-navy tabular-nums">{r.amount}</span>
                </div>
                <p className="text-small break-words text-text">
                  {r.customer} · {r.date}
                </p>
                <Status payment={r.payment} />
              </li>
            ))}
          </ul>
          <table className="hidden w-full border-separate border-spacing-0 md:table">
            <caption className="sr-only">{t.title}</caption>
            <thead>
              <tr className="bg-surface-muted">
                <th scope="col" className={th}>{t.worker}</th>
                <th scope="col" className={th}>{t.customer}</th>
                <th scope="col" className={th}>{t.amount}</th>
                <th scope="col" className={th}>{t.status}</th>
                <th scope="col" className={th}>{t.date}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.payment.id}
                  className="text-small text-text [&>td]:border-b [&>td]:border-border [&>td]:px-3 [&>td]:py-3 last:[&>td]:border-b-0"
                >
                  <td>{r.link}</td>
                  <td className="break-words">{r.customer}</td>
                  <td className="font-semibold whitespace-nowrap text-navy tabular-nums">{r.amount}</td>
                  <td>
                    <Status payment={r.payment} />
                  </td>
                  <td className="whitespace-nowrap">{r.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Panel>
  );
}
