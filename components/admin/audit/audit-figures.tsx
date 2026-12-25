import { Activity, CircleCheck, CircleX, ShieldAlert, UsersRound } from "lucide-react";
import { StatCard } from "@/components/admin/payments/payment-stats";
import type { AuditOverview } from "@/lib/admin-audit";
import { formatAccountDate } from "@/lib/account";
import { ADMIN_TEXT } from "@/lib/constants";

const t = ADMIN_TEXT.auditLog.figures;
const whole = (n: number) => n.toLocaleString("en-US");
const grid = "grid gap-3 sm:grid-cols-2 lg:gap-4 xl:grid-cols-4";

/** The four figures of one period. Without `roles` the last one counts failures instead of alerts. */
export function AuditFigures({ overview: o, from, to }: { overview: AuditOverview; from: string; to: string }) {
  const alerts = o.securityAlerts;
  return (
    <ul aria-label={t.label} className={grid}>
      <StatCard
        label={t.total}
        value={whole(o.total)}
        icon={<Activity />}
        iconClass="text-navy"
        notes={<span>{ADMIN_TEXT.auditLog.period(formatAccountDate(from), formatAccountDate(to))}</span>}
      />
      <StatCard label={t.admins} value={whole(o.activeAdmins)} icon={<UsersRound />} iconClass="text-green" notes={<span>{t.adminsNote}</span>} />
      <StatCard
        label={t.succeeded}
        value={whole(o.succeeded)}
        icon={<CircleCheck />}
        iconClass="text-green"
        notes={<span>{alerts !== null ? t.failedShare(o.notSucceeded) : t.succeededNote}</span>}
      />
      {alerts !== null ? (
        <StatCard
          label={t.alerts}
          value={whole(alerts)}
          icon={<ShieldAlert />}
          iconClass={alerts > 0 ? "text-error" : "text-green"}
          notes={<span>{t.alertsNote}</span>}
        />
      ) : (
        <StatCard
          label={t.failed}
          value={whole(o.notSucceeded)}
          icon={<CircleX />}
          iconClass={o.notSucceeded > 0 ? "text-error" : "text-green"}
          notes={<span>{t.failedNote}</span>}
        />
      )}
    </ul>
  );
}

export function AuditFiguresSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className={`${grid} animate-pulse motion-reduce:animate-none`}>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-28 rounded-card bg-surface" />
      ))}
    </div>
  );
}
