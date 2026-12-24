import Link from "next/link";
import { Eye } from "lucide-react";
import { WorkerAvatar } from "@/components/account/worker-avatar";
import { NeedsReviewBadge, PaymentBadge, TestModeBadge } from "@/components/admin/status-badges";
import type { Period } from "@/lib/admin-dashboard";
import {
  dayAndTime,
  paymentCustomerName,
  paymentsHref,
  type AdminPaymentListItem,
  type PaymentFilters,
} from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.payments;

type Props = {
  payments: readonly AdminPaymentListItem[];
  /** The payment shown in the panel beside the table. */
  selectedId: string;
  path: string;
  period: Period;
  filters: PaymentFilters;
};

/** One page of transactions: a table where its eight columns fit, cards where they do not. No phone numbers. */
export function PaymentResults({ payments, selectedId, path, period, filters }: Props) {
  const rows = payments.map((p) => {
    const worker = p.worker?.name ?? t.deletedWorker;
    const amount = formatEtb(p.amountSantim);
    const label = t.view(worker, amount);
    const current = p.id === selectedId;
    const look =
      "inline-flex size-9 items-center justify-center rounded-full border border-border bg-surface text-navy shadow-sm transition-colors hover:border-green hover:text-green pointer-coarse:size-11 [&_svg]:size-icon-md";
    return {
      p,
      worker,
      amount,
      current,
      customer: paymentCustomerName(p.customer, t.unnamed, t.deletedCustomer),
      ...dayAndTime(p.createdAt),
      action: (
        <>
          {/* Beside the panel it fills the panel; without one it opens the page. */}
          <Link
            href={paymentsHref(path, period, filters, { selected: p.id })}
            scroll={false}
            aria-label={label}
            aria-current={current ? "true" : undefined}
            className={cn(look, "max-xl:hidden", current && "border-green text-green")}
          >
            <Eye aria-hidden="true" />
          </Link>
          <Link href={ROUTES.adminPayment(p.id)} aria-label={label} className={cn(look, "xl:hidden")}>
            <Eye aria-hidden="true" />
          </Link>
        </>
      ),
      badges: (
        <span className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
          <PaymentBadge status={p.status} />
          {p.issue && <NeedsReviewBadge />}
          {p.mode === "test" && <TestModeBadge />}
        </span>
      ),
      reference: (
        <Link href={ROUTES.adminPayment(p.id)} className="text-caption break-all text-navy underline-offset-4 hover:underline">
          {p.reference}
        </Link>
      ),
    };
  });

  return (
    <div className="@container">
      <table className="w-full text-small text-text @max-[44rem]:hidden">
        <caption className="sr-only">{t.tableTitle}</caption>
        <thead className="bg-navy-50 text-left text-navy [&_th]:px-2 [&_th]:py-2.5 [&_th]:font-semibold">
          <tr>
            <th scope="col" className="rounded-l-lg pl-3!">{t.columns.date}</th>
            <th scope="col">{t.columns.customer}</th>
            <th scope="col">{t.columns.worker}</th>
            <th scope="col">{t.columns.amount}</th>
            <th scope="col">{t.columns.provider}</th>
            <th scope="col">{t.columns.status}</th>
            <th scope="col">{t.columns.reference}</th>
            <th scope="col" className="rounded-r-lg">{t.columns.actions}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.p.id}
              className={cn(
                "[&>td]:border-b [&>td]:border-border [&>td]:px-2 [&>td]:py-2.5 last:[&>td]:border-b-0",
                r.current && "xl:bg-green-50",
              )}
            >
              <td className="pl-3! whitespace-nowrap">
                <span className="block text-navy">{r.day}</span>
                <span className="text-caption">{r.time}</span>
              </td>
              <td className="break-words">{r.customer}</td>
              <td>
                <span className="flex items-center gap-2">
                  <WorkerAvatar name={r.worker} photo={r.p.worker?.photoKey ?? null} size="sm" />
                  <span className="min-w-0 break-words">{r.worker}</span>
                </span>
              </td>
              <td className="font-bold whitespace-nowrap text-navy tabular-nums">{r.amount}</td>
              <td className="break-words">{r.p.providerName}</td>
              <td>{r.badges}</td>
              <td className="w-28">{r.reference}</td>
              <td>{r.action}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="flex flex-col gap-3 @min-[44rem]:hidden">
        {rows.map((r) => (
          <li
            key={r.p.id}
            className={cn(
              "flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-4 text-small text-text",
              r.current && "xl:border-green xl:bg-green-50",
            )}
          >
            <div className="flex items-start gap-3">
              <WorkerAvatar name={r.worker} photo={r.p.worker?.photoKey ?? null} size="ml" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold break-words text-navy">{r.worker}</span>
                <span className="break-words">{r.customer}</span>
              </div>
              <span className="shrink-0 font-bold text-navy tabular-nums">{r.amount}</span>
            </div>
            {r.badges}
            <div className="flex items-end justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span>
                  {r.day}, {r.time} · {r.p.providerName}
                </span>
                {r.reference}
              </div>
              <span className="shrink-0">{r.action}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
