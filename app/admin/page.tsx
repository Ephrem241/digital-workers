import type { Metadata } from "next";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { DashboardSkeleton, DashboardView } from "@/components/admin/dashboard/dashboard-view";
import { RangePicker } from "@/components/admin/dashboard/range-picker";
import { can } from "@/lib/admin-access";
import { ethiopianToday, readPeriod } from "@/lib/admin-dashboard";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { getAdminDashboard, listAdminActivity, listFailedJobs, requireAdmin } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.nav.dashboard };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Open to every admin role; the database decides which sections each one gets. */
export default function AdminDashboardPage({ searchParams }: Props) {
  const t = ADMIN_TEXT.dashboard;
  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-h1">{t.title}</h1>
          <p className="text-text">{t.text}</p>
        </div>
        <Suspense fallback={<div aria-hidden="true" className="h-11 w-48 shrink-0 animate-pulse rounded-control bg-surface motion-reduce:animate-none" />}>
          <Range searchParams={searchParams} />
        </Suspense>
      </div>
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><DashboardSkeleton /></div>}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Range({ searchParams }: Props) {
  const [sp] = await Promise.all([searchParams, requireAdmin(ROUTES.admin, null)]);
  const today = ethiopianToday(new Date());
  return <RangePicker period={readPeriod(sp, today)} today={today} path={ROUTES.admin} />;
}

async function DashboardContent({ searchParams }: Props) {
  const [sp, { access }] = await Promise.all([searchParams, requireAdmin(ROUTES.admin, null)]);
  const now = new Date();
  const period = readPeriod(sp, ethiopianToday(now));
  const [dashboard, activity, failedJobs] = await Promise.all([
    getAdminDashboard(period),
    listAdminActivity({ area: null, from: null, to: null }, 1, 6),
    can(access, "workers") || can(access, "finance") ? listFailedJobs() : [],
  ]);
  if (!dashboard) return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  return (
    <DashboardView
      dashboard={dashboard}
      activity={activity?.items ?? null}
      failedJobs={failedJobs}
      access={access}
      period={period}
      path={ROUTES.admin}
      now={now}
    />
  );
}
