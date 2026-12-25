import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Clock, ShoppingCart, Wallet } from "lucide-react";
import { Sparkline } from "@/components/admin/charts/sparkline";
import { ChangeBadge } from "@/components/admin/dashboard/stat-cards";
import { failureRate, formatPercent, successRate, type PaymentAnalytics } from "@/lib/admin-payments";
import { ADMIN_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.payments.cards;
const whole = (n: number) => n.toLocaleString("en-US");

export function StatCard({
  label,
  value,
  icon,
  iconClass,
  valueClass = "text-navy",
  notes,
  line,
  className,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  iconClass: string;
  valueClass?: string;
  notes: ReactNode;
  /** The shape of the figure over the period, with its colour. */
  line?: { values: readonly number[]; className: string };
  className?: string;
}) {
  return (
    <li
      className={cn(
        "relative flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-card border border-border bg-surface p-4 shadow-sm",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3 xl:gap-2.5">
        <span aria-hidden="true" className={cn("shrink-0 [&_svg]:size-9 xl:[&_svg]:size-7", iconClass)}>
          {icon}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-small text-text">{label}</span>
          <span className={cn("text-h4 font-bold break-words tabular-nums", valueClass)}>{value}</span>
        </div>
      </div>
      <div className="flex flex-col items-start gap-1 text-caption text-text">{notes}</div>
      {line && (
        <div className={cn("-mx-4 -mb-4", line.className)}>
          <Sparkline values={line.values} className="h-10" />
        </div>
      )}
    </li>
  );
}

/** Revenue, transactions, successful, failed and pending in the chosen period. */
export function PaymentStats({ analytics: a }: { analytics: PaymentAnalytics }) {
  const { counts: c, series } = a;
  return (
    <ul
      aria-label={t.label}
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]"
    >
      <StatCard
        label={t.revenue}
        value={formatEtb(a.revenue.current)}
        icon={<Wallet />}
        iconClass="text-green"
        valueClass="text-green"
        className="max-md:col-span-2"
        notes={
          <>
            <ChangeBadge figure={a.revenue} tone="green" />
            <span>{t.revenueAll(formatEtb(a.revenue.total))}</span>
          </>
        }
        line={{ values: series.map((p) => p.revenue), className: "text-green" }}
      />
      <StatCard
        label={t.transactions}
        value={whole(c.transactions)}
        icon={<ShoppingCart />}
        iconClass="text-green"
        notes={
          <ChangeBadge
            figure={{ total: c.transactions, current: c.transactions, previous: c.previousTransactions }}
            tone="green"
          />
        }
        line={{ values: series.map((p) => p.transactions), className: "text-info" }}
      />
      <StatCard
        label={t.successful}
        value={whole(c.successful)}
        icon={<CircleCheck />}
        iconClass="text-green"
        notes={
          <>
            <span className="font-semibold text-green-700">{t.successRate(formatPercent(successRate(c)))}</span>
            {c.refunded > 0 && <span>{t.refunded(c.refunded)}</span>}
          </>
        }
        line={{ values: series.map((p) => p.successful), className: "text-green" }}
      />
      <StatCard
        label={t.failed}
        value={whole(c.failed)}
        icon={<CircleAlert />}
        iconClass="text-error"
        notes={
          <>
            <span className="font-semibold text-error">{t.failedShare(formatPercent(failureRate(c)))}</span>
            {c.cancelled > 0 && <span>{t.cancelled(c.cancelled)}</span>}
          </>
        }
        line={{ values: series.map((p) => p.failed), className: "text-error" }}
      />
      <StatCard
        label={t.pending}
        value={whole(c.pending)}
        icon={<Clock />}
        iconClass="text-warning"
        notes={<span>{c.pending > 0 ? t.pendingText : t.pendingNone}</span>}
      />
    </ul>
  );
}
