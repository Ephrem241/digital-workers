import Link from "next/link";
import type { ReactNode } from "react";
import { ChartColumn, ChevronRight, CirclePlus, Clock, CreditCard, History, Settings, UserRound, UsersRound, Wallet, Zap } from "lucide-react";
import { WorkerAvatar } from "@/components/account/worker-avatar";
import { ActivityIcon } from "@/components/admin/activity-icon";
import { AnalyticsChart } from "@/components/admin/charts/analytics-chart";
import { DonutChart } from "@/components/admin/charts/donut-chart";
import { FailedJobs } from "@/components/admin/failed-jobs";
import { VerificationBadge } from "@/components/admin/status-badges";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { can, type AdminAccess } from "@/lib/admin-access";
import { describeActivity, type ActivityEvent } from "@/lib/admin-activity";
import {
  periodLabel,
  relativeTime,
  salesSlices,
  viewAllowed,
  viewHref,
  VIEWS,
  type AdminDashboard,
  type Metric,
  type Period,
} from "@/lib/admin-dashboard";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import type { FailedJob } from "@/lib/services/admin";
import { cn } from "@/lib/utils";
import { Panel, PanelEmpty, PanelTitle } from "./panel";
import { RecentTransactions } from "./recent-transactions";
import { MainStats, SmallStats } from "./stat-cards";

const t = ADMIN_TEXT.dashboard;
type Access = Pick<AdminAccess, "permissions">;

/**
 * The dashboard below its heading (spec 0010). Draws only what it is given:
 * the database leaves out every section the role may not see, and the grid
 * closes up around it.
 */
export function DashboardView({
  dashboard: d,
  activity,
  failedJobs,
  access,
  period,
  path,
  now,
}: {
  dashboard: AdminDashboard;
  /** null when it could not be loaded. */
  activity: readonly ActivityEvent[] | null;
  failedJobs: readonly FailedJob[];
  access: Access;
  period: Period;
  /** The page the view links point to. */
  path: string;
  now: Date;
}) {
  const metrics: Metric[] = [
    d.revenue && ("revenue" as const),
    d.customers && ("customers" as const),
    d.workers && ("workers" as const),
    d.purchases && ("purchases" as const),
  ].filter((m) => m !== null);
  const threeCards = d.recentWorkers !== null && d.sales !== null;

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {d.needsReview > 0 && (
        <Alert tone="warning" size="sm" title={t.reviewAlert.title(d.needsReview)}>
          {t.reviewAlert.text}{" "}
          <Link href={ROUTES.adminPayments} className="font-semibold text-navy underline underline-offset-4">
            {t.reviewAlert.link}
          </Link>
        </Alert>
      )}
      <FailedJobs jobs={failedJobs} />
      <MainStats dashboard={d} />
      <SmallStats dashboard={d} />

      <div className="grid gap-5 lg:gap-6 xl:grid-cols-[minmax(0,64fr)_minmax(0,36fr)]">
        <Card role="region" aria-labelledby="analytics-title" className="min-w-0">
          <AnalyticsChart
            heading={<PanelTitle id="analytics-title" title={t.analytics.title} icon={<ChartColumn className="text-navy" />} />}
            series={d.series}
            metrics={metrics}
            view={period.view}
            period={periodLabel(period)}
            viewControl={<ViewControl period={period} path={path} />}
          />
        </Card>
        <RecentActivity activity={activity} access={access} now={now} />
      </div>

      <div
        className={cn(
          "grid gap-5 lg:grid-cols-2 lg:gap-6",
          threeCards && "xl:grid-cols-[minmax(0,39fr)_minmax(0,32fr)_minmax(0,29fr)]",
        )}
      >
        {d.recentWorkers && <RecentWorkers workers={d.recentWorkers} />}
        {d.sales && <Sales sales={d.sales} />}
        <QuickActions access={access} className={threeCards ? "lg:max-xl:col-span-2" : undefined} />
      </div>

      {d.transactions && <RecentTransactions transactions={d.transactions} />}
    </div>
  );
}

/** Daily, Weekly, Monthly, Yearly. A step with too many points is not a link. */
function ViewControl({ period, path }: { period: Period; path: string }) {
  const a = t.analytics;
  const look = "inline-flex h-9 items-center rounded-full px-2.5 text-small font-semibold sm:px-3 pointer-coarse:min-h-11";
  return (
    <ul aria-label={a.viewLabel} className="flex rounded-full bg-surface-muted p-1">
      {VIEWS.map((v) => {
        const current = v === period.view;
        return (
          <li key={v}>
            {viewAllowed(v, period) ? (
              <Link
                href={viewHref(path, period, v)}
                scroll={false}
                aria-current={current ? "true" : undefined}
                className={cn(look, current ? "bg-surface text-navy shadow-sm" : "text-text hover:text-navy")}
              >
                {a.views[v]}
              </Link>
            ) : (
              <span title={a.tooManyPoints} className={cn(look, "cursor-not-allowed text-subtle")}>
                {a.views[v]}
                <span className="sr-only">, {a.tooManyPoints}</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function RecentActivity({ activity, access, now }: { activity: readonly ActivityEvent[] | null; access: Access; now: Date }) {
  const a = t.activity;
  return (
    <Panel
      id="activity-title"
      title={a.title}
      icon={<History className="text-navy" />}
      link={{ href: ROUTES.adminAuditLog, text: a.viewAll, label: a.viewAllLabel }}
    >
      {activity === null ? (
        <PanelEmpty>{ADMIN_TEXT.errors.loadTitle}</PanelEmpty>
      ) : activity.length === 0 ? (
        <PanelEmpty>{a.empty}</PanelEmpty>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {activity.map((e) => (
            <ActivityRow key={e.id} event={e} access={access} now={now} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ActivityRow({ event: e, access, now }: { event: ActivityEvent; access: Access; now: Date }) {
  const { title, subject, href } = describeActivity(e, access);
  // The worker's photo, or a person's initials. Some events have neither.
  const aboutPerson = e.area === "customer" || e.area === "role";
  const name = aboutPerson ? e.profile?.name : e.worker?.name;
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      {name ? (
        <WorkerAvatar name={name} photo={aboutPerson ? null : (e.worker?.photoKey ?? null)} size="ml" />
      ) : (
        <span aria-hidden="true" className="size-11 shrink-0 rounded-full bg-surface-muted" />
      )}
      <ActivityIcon event={e} />
      <div className="min-w-0 flex-1">
        {href ? (
          <Link href={href} className="text-small font-semibold text-navy underline-offset-4 hover:underline">
            {title}
          </Link>
        ) : (
          <p className="text-small font-semibold text-navy">{title}</p>
        )}
        <p className="line-clamp-2 text-small break-words text-text">{subject}</p>
      </div>
      <time dateTime={e.occurredAt} className="shrink-0 self-start pt-0.5 text-caption text-muted">
        {relativeTime(e.occurredAt, now)}
      </time>
    </li>
  );
}

function RecentWorkers({ workers }: { workers: NonNullable<AdminDashboard["recentWorkers"]> }) {
  const w = t.workers;
  return (
    <Panel
      id="workers-title"
      title={w.title}
      icon={<UsersRound className="text-green" />}
      link={{ href: ROUTES.adminWorkers, text: w.viewAll, label: w.viewAllLabel }}
    >
      {workers.length === 0 ? (
        <PanelEmpty>{w.empty}</PanelEmpty>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {workers.map((worker) => (
            <li key={worker.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-2 py-3 first:pt-0 last:pb-0">
              <WorkerAvatar name={worker.displayName} photo={worker.photoKey} size="ml" />
              <div className="min-w-16 flex-1">
                <p className="text-small font-semibold break-words text-navy">{worker.displayName}</p>
                <p className="text-small break-words text-text">{worker.profession}</p>
              </div>
              <VerificationBadge status={worker.verificationStatus} />
              <Link
                href={ROUTES.adminWorker(worker.id)}
                aria-label={w.manageLabel(worker.displayName)}
                className="ml-auto inline-flex h-9 items-center gap-0.5 rounded-control border border-border bg-surface px-2.5 text-small font-semibold text-navy shadow-sm transition-colors hover:border-green pointer-coarse:min-h-11"
              >
                {w.manage}
                <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Sales({ sales }: { sales: NonNullable<AdminDashboard["sales"]> }) {
  const slices = salesSlices(sales);
  return (
    <Panel id="sales-title" title={t.sales.title} icon={<Wallet className="text-green" />}>
      {slices.length === 0 ? <PanelEmpty>{t.sales.empty}</PanelEmpty> : <DonutChart slices={slices} />}
    </Panel>
  );
}

function QuickActions({ access, className }: { access: Access; className?: string }) {
  const a = t.actions;
  const actions: { label: string; icon: ReactNode; href?: string }[] = [
    ...(can(access, "workers")
      ? [
          { label: a.addWorker, icon: <CirclePlus />, href: ROUTES.adminNewWorker },
          { label: a.manageWorkers, icon: <UsersRound />, href: ROUTES.adminWorkers },
          { label: a.reviewPending, icon: <Clock />, href: `${ROUTES.adminWorkers}?status=pending` },
        ]
      : []),
    ...(can(access, "customers") ? [{ label: a.manageCustomers, icon: <UserRound />, href: ROUTES.adminCustomers }] : []),
    ...(can(access, "finance")
      ? [
          { label: a.viewTransactions, icon: <CreditCard />, href: ROUTES.adminPayments },
          { label: a.reports, icon: <ChartColumn /> },
        ]
      : []),
    ...(can(access, "roles") ? [{ label: a.settings, icon: <Settings /> }] : []),
  ];
  const look =
    "flex h-full min-h-20 flex-col items-center justify-center gap-1.5 rounded-control border px-2 py-3 text-center text-small font-medium [&_svg]:size-6";
  return (
    <Panel id="actions-title" title={a.title} icon={<Zap className="text-accent" />} className={className}>
      <ul className="grid grid-cols-2 gap-3">
        {actions.map(({ label, icon, href }) => (
          <li key={label} className="last:odd:col-span-2">
            {href ? (
              <Link
                href={href}
                className={cn(
                  look,
                  "border-border bg-surface text-navy shadow-sm transition-[border-color,box-shadow] hover:border-green hover:shadow-md [&_svg]:text-green",
                )}
              >
                <span aria-hidden="true" className="contents">{icon}</span>
                {label}
              </Link>
            ) : (
              <span className={cn(look, "border-dashed border-border bg-surface-muted text-text [&_svg]:text-muted")}>
                <span aria-hidden="true" className="contents">{icon}</span>
                {label}
                <span className="text-caption">{ADMIN_TEXT.nav.comingSoon}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Shaped like the page, so little moves when the figures arrive. */
export function DashboardSkeleton() {
  const box = "rounded-card bg-surface shadow-sm ring-1 ring-border";
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-5 motion-reduce:animate-none lg:gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={cn(box, "h-40")} />
        ))}
      </div>
      <div className="grid gap-5 lg:gap-6 xl:grid-cols-[minmax(0,64fr)_minmax(0,36fr)]">
        <div className={cn(box, "h-112")} />
        <div className={cn(box, "h-112")} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6">
        <div className={cn(box, "h-72")} />
        <div className={cn(box, "h-72")} />
      </div>
    </div>
  );
}
