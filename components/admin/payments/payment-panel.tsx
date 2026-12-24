import type { ReactNode } from "react";
import { Ban, CircleCheck, CircleX, Clock, Info, Undo2 } from "lucide-react";
import { WorkerAvatar } from "@/components/account/worker-avatar";
import { Panel } from "@/components/admin/dashboard/panel";
import { NeedsReviewBadge, TestModeBadge } from "@/components/admin/status-badges";
import { ButtonLink } from "@/components/ui/button";
import { formatDateTime, paymentCustomerName, type AdminPaymentListItem } from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.payments;

const LOOK: Record<AdminPaymentListItem["status"], { icon: ReactNode; circle: string; title: string }> = {
  succeeded: { icon: <CircleCheck />, circle: "bg-green-50 text-green", title: "text-green" },
  failed: { icon: <CircleX />, circle: "bg-error-50 text-error", title: "text-error" },
  cancelled: { icon: <Ban />, circle: "bg-surface-muted text-muted", title: "text-navy" },
  pending: { icon: <Clock />, circle: "bg-warning-50 text-warning", title: "text-navy" },
  refunded: { icon: <Undo2 />, circle: "bg-navy-50 text-navy", title: "text-navy" },
};

/** The chosen transaction beside the table, from 1280 px up. */
export function PaymentPanel({ payment: p }: { payment: AdminPaymentListItem }) {
  const look = LOOK[p.status];
  const state = t.panel.states[p.status === "succeeded" && p.access !== "unlocked" ? "succeededNoAccess" : p.status];
  const worker = p.worker?.name ?? t.deletedWorker;
  const rows: [string, ReactNode][] = [
    [t.panel.reference, <span key="r" className="break-all">{p.reference}</span>],
    [t.panel.date, formatDateTime(p.createdAt)],
    [t.panel.amount, <span key="a" className="font-bold text-navy tabular-nums">{formatEtb(p.amountSantim)}</span>],
    [t.panel.customer, paymentCustomerName(p.customer, t.unnamed, t.deletedCustomer)],
    [
      t.panel.worker,
      <span key="w" className="flex items-center gap-2">
        <WorkerAvatar name={worker} photo={p.worker?.photoKey ?? null} size="sm" />
        <span className="min-w-0 break-words">{worker}</span>
      </span>,
    ],
    [t.panel.provider, p.providerName],
  ];
  return (
    <Panel
      id="payment-panel-title"
      title={t.panel.title}
      icon={<Info className="text-navy" />}
      className="self-start max-xl:hidden"
    >
      <div aria-live="polite" className="flex flex-col gap-4">
        <div className="flex items-center gap-3 border-y border-border py-4">
          <span aria-hidden="true" className={cn("inline-flex size-12 shrink-0 items-center justify-center rounded-full [&_svg]:size-7", look.circle)}>
            {look.icon}
          </span>
          <div className="flex min-w-0 flex-col">
            <p className={cn("font-bold", look.title)}>{state.title}</p>
            <p className="text-small text-text">{state.text}</p>
          </div>
        </div>
        {(p.issue || p.mode === "test") && (
          <div className="flex flex-wrap gap-1.5">
            {p.issue && <NeedsReviewBadge />}
            {p.mode === "test" && <TestModeBadge />}
          </div>
        )}
        <dl className="flex flex-col gap-3 text-small">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-2">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 break-words text-navy">{value}</dd>
            </div>
          ))}
        </dl>
        <ButtonLink href={ROUTES.adminPayment(p.id)} variant="secondary" size="md" fullWidth>
          {t.panel.open}
        </ButtonLink>
      </div>
    </Panel>
  );
}
