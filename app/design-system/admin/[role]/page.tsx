import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminDrawer, AdminSidebarNav, AdminUserMenu } from "@/components/admin/admin-frame";
import { adminNavItems } from "@/components/admin/admin-nav";
import { AdminShell } from "@/components/admin/admin-shell";
import { AuditLog } from "@/components/admin/audit-log";
import { DashboardSkeleton, DashboardView } from "@/components/admin/dashboard/dashboard-view";
import { RangePicker } from "@/components/admin/dashboard/range-picker";
import { ShellNav } from "@/components/shell/shell-nav";
import { ShellSidebar } from "@/components/shell/shell-sidebar";
import { ADMIN_ROLES, can, type AdminAccess, type AdminPermission, type AdminRole } from "@/lib/admin-access";
import { visibleAreas } from "@/lib/admin-activity";
import { ethiopianToday, readPeriod } from "@/lib/admin-dashboard";
import { isClerkConfigured } from "@/lib/clerk";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { demoAdminActivity, demoAdminDashboard } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Admin dashboard (demo)", robots: { index: false, follow: false } };

/*
 * Development-only preview of the admin dashboard with invented figures
 * (spec 0010): /design-system/admin/super_admin, /admin, /finance_admin,
 * /empty and /audit-log. The permission lists below are for this preview
 * only; the real ones come from Postgres.
 */
const PREVIEW: Record<AdminRole, AdminPermission[]> = {
  super_admin: ["workers", "customers", "finance", "roles"],
  admin: ["workers", "customers"],
  finance_admin: ["finance"],
};

type Props = {
  params: Promise<{ role: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function AdminPreviewPage(props: Props) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Preview {...props} />
    </Suspense>
  );
}

async function Preview({ params, searchParams }: Props) {
  const [{ role: slug }, sp] = await Promise.all([params, searchParams]);
  const role = ADMIN_ROLES.find((r) => r === slug) ?? "super_admin";
  const access: AdminAccess = { role, fullName: "Demo Admin", permissions: PREVIEW[role] };
  const path = `/design-system/admin/${slug}`;
  const canSignOut = isClerkConfigured();
  await connection(); // the preview uses the current time
  const now = new Date();
  const today = ethiopianToday(now);
  const period = readPeriod(sp, today);
  const audit = slug === "audit-log";
  const empty = slug === "empty";
  const t = audit ? ADMIN_TEXT.auditLog : ADMIN_TEXT.dashboard;
  const areas = visibleAreas(access);
  const activity = empty ? [] : demoAdminActivity(now)
        .filter((e) => areas.includes(e.area))
        // As in the database: no amounts without the finance permission.
        .map((e) => (can(access, "finance") ? e : { ...e, amountSantim: null, paymentId: null }));

  // The current item is marked by path, so point it at this page.
  const currentHref = audit ? ROUTES.adminAuditLog : ROUTES.admin;
  const items = adminNavItems(access).map((i) => (i.href === currentHref ? { ...i, href: path } : i));

  return (
    <AdminShell
      sidebar={
        <ShellSidebar
          label={ADMIN_TEXT.nav.label}
          canSignOut={canSignOut}
          nav={slug === "loading" ? <AdminSidebarNav access={null} /> : <ShellNav items={items} />}
        />
      }
      drawer={<AdminDrawer access={access} canSignOut={canSignOut} />}
      account={<AdminUserMenu access={access} canSignOut={canSignOut} />}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className={audit ? "text-h2" : "text-h1"}>{t.title}</h1>
          <p className="text-text">{t.text}</p>
        </div>
        {!audit && <RangePicker period={period} today={today} path={path} />}
      </div>
      {slug === "loading" ? (
        <DashboardSkeleton />
      ) : audit ? (
        <AuditLog
          result={{ items: activity, total: 47, page: 2, totalPages: 3 }}
          filters={{ area: null, from: null, to: null }}
          access={access}
        />
      ) : (
        <DashboardView
          dashboard={demoAdminDashboard(period, access.permissions, empty, now)}
          activity={activity.slice(0, 6)}
          failedJobs={[]}
          access={access}
          period={period}
          path={path}
          now={now}
        />
      )}
    </AdminShell>
  );
}
