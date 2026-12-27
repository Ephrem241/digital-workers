import type { ReactNode } from "react";
import { Bell, CalendarDays, CircleCheck, ShieldAlert, ShieldCheck } from "lucide-react";
import { ListError } from "@/components/account/list-states";
import { healthPercent, NOTIFICATIONS_MAX_TOTAL, type NotificationOverview } from "@/lib/admin-notifications";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.notifications.figures;
const grid = "grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-4";
const whole = (n: number) => (n >= NOTIFICATIONS_MAX_TOTAL ? "10,000+" : n.toLocaleString("en-US"));

export function NotificationFigures({ overview: o }: { overview: NotificationOverview | null }) {
  if (!o) return <ListError title={t.error} text={ADMIN_TEXT.errors.loadText} />;
  const { passed, run, skipped, failed } = o.health;
  const healthy = run > 0 && passed === run;
  const problems = (failed ?? []).map((f) => t.failed[f] ?? f);
  return (
    <ul aria-label={t.label} className={grid}>
      <Figure icon={<Bell />} iconClass="text-info" value={whole(o.unread)} label={t.unread} />
      <Figure icon={<CircleCheck />} iconClass="text-green" value={whole(o.total)} label={t.total} />
      <Figure icon={<CalendarDays />} iconClass="text-navy" value={whole(o.today)} label={t.today} />
      <Figure
        icon={healthy ? <ShieldCheck /> : <ShieldAlert />}
        iconClass={healthy ? "text-green" : "text-warning"}
        value={run === 0 ? "–" : `${healthPercent(o.health)}%`}
        label={t.health}
        note={
          healthy && skipped === 0 ? null : (
            <>
              {t.checks(passed, run)}
              {skipped > 0 && ` · ${t.skipped(skipped)}`}
              {problems.length > 0 && <span className="block">{problems.join(", ")}</span>}
            </>
          )
        }
      />
    </ul>
  );
}

function Figure({ icon, iconClass, value, label, note }: { icon: ReactNode; iconClass: string; value: string; label: string; note?: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-card border border-border bg-surface px-3 py-3 sm:gap-5 sm:px-5 sm:py-4 shadow-sm">
      <span aria-hidden="true" className={cn("shrink-0 [&_svg]:size-8 sm:[&_svg]:size-11", iconClass)}>
        {icon}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-h3 font-bold text-navy tabular-nums">{value}</span>
        <span className="text-small text-text">{label}</span>
        {note && <span className="text-caption text-text">{note}</span>}
      </span>
    </li>
  );
}

export function NotificationFiguresSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className={cn(grid, "animate-pulse motion-reduce:animate-none")}>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-23 rounded-card bg-surface" />
      ))}
    </div>
  );
}
