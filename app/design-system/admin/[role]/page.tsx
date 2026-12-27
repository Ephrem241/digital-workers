import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { ListError } from "@/components/account/list-states";
import { AdminDrawer, AdminSidebarNav, AdminUserMenu } from "@/components/admin/admin-frame";
import { adminNavItems } from "@/components/admin/admin-nav";
import { AdminShell } from "@/components/admin/admin-shell";
import { AuditEventDetail } from "@/components/admin/audit/audit-event";
import { AuditFigures, AuditFiguresSkeleton } from "@/components/admin/audit/audit-figures";
import { AuditHeading, AuditTable, AuditTableSkeleton } from "@/components/admin/audit/audit-view";
import { NotificationsBell } from "@/components/admin/notifications/bell";
import { NotificationFigures, NotificationFiguresSkeleton } from "@/components/admin/notifications/figures";
import { NotificationsHeading } from "@/components/admin/notifications/heading";
import { MarkAllButton } from "@/components/admin/notifications/mark-all-button";
import { NotificationDetails, NotificationDetailsSkeleton } from "@/components/admin/notifications/notification-details";
import { NotificationList, NotificationListSkeleton } from "@/components/admin/notifications/notification-list";
import { PreferencesCard } from "@/components/admin/notifications/preferences-card";
import { NotificationsWorkspace } from "@/components/admin/notifications/workspace";
import { DashboardSkeleton, DashboardView } from "@/components/admin/dashboard/dashboard-view";
import { RangePicker } from "@/components/admin/dashboard/range-picker";
import { PaymentDetail } from "@/components/admin/payments/payment-detail";
import { PaymentFigures, PaymentFiguresSkeleton } from "@/components/admin/payments/payment-figures";
import { PaymentsHeading, PaymentTable, PaymentTableSkeleton } from "@/components/admin/payments/payments-view";
import { ExportMenu } from "@/components/admin/reports/export-menu";
import { ReportBody } from "@/components/admin/reports/report-body";
import { ReportFilters } from "@/components/admin/reports/report-filters";
import { PaymentList, RecentReports, ReportHistory, WorkerList } from "@/components/admin/reports/report-lists";
import { ControlsSkeleton, ReportsHeading, ReportSkeleton, ReportTabs } from "@/components/admin/reports/reports-frame";
import { AdminsTab } from "@/components/admin/settings/admins-tab";
import { CategoriesTab } from "@/components/admin/settings/categories-tab";
import { GeneralTab } from "@/components/admin/settings/general-tab";
import { NotificationsTab } from "@/components/admin/settings/notifications-tab";
import { PaymentsTab } from "@/components/admin/settings/payments-tab";
import { PricingTab } from "@/components/admin/settings/pricing-tab";
import { SecurityTab } from "@/components/admin/settings/security-tab";
import { SettingsError, SettingsHeading, SettingsSkeleton, StatusPill } from "@/components/admin/settings/settings-frame";
import { SettingsTabs } from "@/components/admin/settings/settings-tabs";
import { SystemTab } from "@/components/admin/settings/system-tab";
import { CreateTicketView } from "@/components/admin/support/create-view";
import { NewTicketButton, SupportFigures, SupportFiguresSkeleton, SupportHeading, SupportWorkspace } from "@/components/admin/support/support-frame";
import { TicketDetails, TicketDetailsSkeleton } from "@/components/admin/support/ticket-details";
import { TicketList, TicketListSkeleton } from "@/components/admin/support/ticket-list";
import { RequestForm } from "@/components/account/support/request-form";
import { MyTicketList } from "@/components/account/support/ticket-list";
import { MyTicketView } from "@/components/account/support/ticket-view";
import { WorkerDetail } from "@/components/admin/workers/worker-detail";
import { WorkerForm } from "@/components/admin/workers/worker-form";
import { WorkerPreview } from "@/components/admin/workers/worker-preview";
import { WorkerDetailSkeleton, WorkerFormHeading, WorkerFormSkeleton } from "@/components/admin/workers/worker-page-bits";
import { WorkersHeading, WorkersSkeleton, WorkersView } from "@/components/admin/workers/workers-view";
import { Card } from "@/components/ui/card";
import { ShellNav } from "@/components/shell/shell-nav";
import { ShellSidebar } from "@/components/shell/shell-sidebar";
import { BackToAuditLog, BackToPayments, BackToWorkers } from "@/components/admin/back-link";
import { workerFormValues } from "@/lib/admin";
import { ADMIN_ROLES, can, type AdminAccess, type AdminPermission, type AdminRole } from "@/lib/admin-access";
import { visibleAreas } from "@/lib/admin-activity";
import { readAuditFilters } from "@/lib/admin-audit";
import {
  bellItems,
  notificationsHref,
  NOTIFICATIONS_PAGE_SIZE,
  openIdFromParam,
  readNotificationFilters,
  visibleCategories,
} from "@/lib/admin-notifications";
import { paymentFilterParams, readPaymentFilters } from "@/lib/admin-payments";
import { exportParams, readReportFilters, reportFilterParams } from "@/lib/admin-reports";
import { systemHealth, visibleTabs } from "@/lib/admin-settings";
import { readWorkerFilters, workerCode } from "@/lib/admin-workers";
import { ethiopianToday, readPeriod, type Period } from "@/lib/admin-dashboard";
import { isClerkConfigured } from "@/lib/clerk";
import { ADMIN_TEXT, ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { replyToTicket } from "@/lib/services/admin-support-actions";
import { replyToMyTicket } from "@/lib/services/support-actions";
import { handledCategories, readTicketFilters, ticketCode, ticketIdFromParam, ticketsHref, TICKETS_PAGE_SIZE } from "@/lib/support";
import {
  DEMO_ADMIN_CATEGORIES,
  DEMO_FORM_CATEGORIES,
  DEMO_ADMIN_WORKER_LIST,
  DEMO_NOTIFICATION_OVERVIEW,
  DEMO_NOTIFICATION_PREFERENCES,
  DEMO_PAYMENT_PROVIDERS,
  DEMO_PRICE_RULES,
  DEMO_SETTINGS_CATEGORIES,
  DEMO_SUPPORT_OVERVIEW,
  DEMO_TICKET_HANDLERS,
  demoMyTicket,
  demoMyTickets,
  demoTicket,
  demoTicketPayments,
  demoTickets,
  DEMO_WORKER_COUNTS,
  DEMO_WORKER_HISTORY,
  DEMO_WORKER_LOCATIONS,
  demoAdminActivity,
  demoAdminDashboard,
  demoAdmins,
  demoAdminSettings,
  demoAdminWorker,
  demoNotificationDetail,
  demoNotifications,
  demoPaymentAnalytics,
  demoPaymentDetail,
  demoPayments,
  demoReport,
  demoReportExports,
  demoReportFilterOptions,
  demoReportPayments,
  demoReportWorkers,
  demoPriceChanges,
  demoProviderStatus,
  demoSignIns,
  demoSystemStatus,
  DEMO_AUDIT_OVERVIEW,
  demoAuditDetail,
  demoAuditEvents,
} from "@/lib/demo-data";

export const metadata: Metadata = { title: "Admin dashboard (demo)", robots: { index: false, follow: false } };

/*
 * Development-only preview of the admin dashboard with invented figures
 * (spec 0010): /design-system/admin/super_admin, /admin, /finance_admin,
 * and /empty. Audit Logs (spec 0017): /audit-log, /audit-log-finance,
 * /audit-log-empty, /audit-log-loading, /audit-log-failed, /audit-event and
 * /audit-event-failed. Worker Management (spec 0011): /workers, /workers-empty,
 * /workers-loading, /worker, /worker-verified, /worker-suspended, /worker-new and
 * /worker-edit. Worker form completion (spec 0012): /worker-preview. Transactions
 * (spec 0014): /payments, /payments-empty, /payments-loading, /payment,
 * /payment-review, /payment-pending and /payment-refunded. Reports (spec 0015):
 * /reports with ?report=, /reports-empty, /reports-loading and /reports-history.
 * Settings (spec 0016): /settings-general and one for each other tab,
 * /settings-payments-empty, /settings-problems (failed checks) and
 * /settings-loading. Notifications (spec 0018): /notifications (with ?open=24 to
 * 15, and the filters), /notifications-finance, /notifications-empty,
 * /notifications-loading and /notifications-failed. Support (spec 0019): /support
 * (with ?ticket=142 to 136, and the filters), /support-admin, /support-finance,
 * /support-empty, /support-loading, /support-failed, /support-new, and the
 * customer's pages /support-customer (with ?ticket=) and /support-customer-empty. The permission lists below are for this preview only; the
 * real ones come from Postgres.
 */
const PREVIEW: Record<AdminRole, AdminPermission[]> = {
  super_admin: ["workers", "customers", "finance", "roles", "settings"],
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
  const empty = slug === "empty";
  const t = ADMIN_TEXT.dashboard;
  const areas = visibleAreas(access);
  const activity = empty ? [] : demoAdminActivity(now)
        .filter((e) => areas.includes(e.area))
        // As in the database: no amounts without the finance permission.
        .map((e) => (can(access, "finance") ? e : { ...e, amountSantim: null, paymentId: null }));

  // The current item is marked by path, so point it at this page.
  const workers = workersPreview(slug, path, sp);
  const payments = paymentsPreview(slug, path, sp, period, today, now, access);
  const reports = reportsPreview(slug, path, sp, period, today, now);
  const settings = settingsPreview(slug, now, access);
  const audit = auditPreview(slug, path, sp, today, now, access);
  const notifications = notificationsPreview(slug, path, sp, now, access);
  const support = supportPreview(slug, path, sp, now, access);
  if (support && slug.startsWith("support-customer")) return support;
  const currentHref = support
    ? ROUTES.adminSupport
    : settings
    ? ROUTES.adminSettings
    : notifications
    ? ROUTES.adminNotifications
    : audit
    ? ROUTES.adminAuditLog
    : workers
      ? ROUTES.adminWorkers
      : payments
        ? ROUTES.adminPayments
        : reports
          ? ROUTES.adminReports
          : ROUTES.admin;
  const items = adminNavItems(access).map((i) => (i.href === currentHref ? { ...i, href: path } : i));

  const frame = (children: ReactNode) => (
    <AdminShell
      sidebar={
        <ShellSidebar
          label={ADMIN_TEXT.nav.label}
          canSignOut={canSignOut}
          nav={slug === "loading" ? <AdminSidebarNav access={null} /> : <ShellNav items={items} />}
        />
      }
      drawer={<AdminDrawer access={access} canSignOut={canSignOut} />}
      account={
        <div className="flex items-center gap-2 sm:gap-3">
          <NotificationsBell
            data={{ unread: empty ? 0 : 3, items: empty ? [] : bellItems(demoNotifications(now).filter((n) => !n.read), access, now) }}
          />
          <AdminUserMenu access={access} canSignOut={canSignOut} />
        </div>
      }
    >
      {children}
    </AdminShell>
  );
  if (workers) return frame(workers);
  if (payments) return frame(payments);
  if (reports) return frame(reports);
  if (settings) return frame(settings);
  if (audit) return frame(audit);
  if (notifications) return frame(notifications);
  if (support) return frame(support);

  return frame(
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-h1">{t.title}</h1>
          <p className="text-text">{t.text}</p>
        </div>
        <RangePicker period={period} today={today} path={path} />
      </div>
      {slug === "loading" ? (
        <DashboardSkeleton />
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
    </>,
  );
}

/** The Audit Logs screens, or null for the other previews. Exporting needs a real admin. */
function auditPreview(
  slug: string,
  path: string,
  sp: Record<string, string | string[] | undefined>,
  today: string,
  now: Date,
  access: AdminAccess,
): ReactNode {
  if (slug === "audit-event" || slug === "audit-event-failed") {
    return (
      <>
        <BackToAuditLog />
        <AuditEventDetail detail={demoAuditDetail(now, slug === "audit-event-failed")} access={access} />
      </>
    );
  }
  if (!slug.startsWith("audit-log")) return null;
  if (slug === "audit-log-loading") {
    return (
      <>
        <AuditHeading />
        <AuditFiguresSkeleton />
        <AuditTableSkeleton />
      </>
    );
  }
  const filters = readAuditFilters(sp, today);
  const failed = slug === "audit-log-failed";
  const empty = slug === "audit-log-empty";
  // As in the database: other roles get neither addresses nor events outside their areas.
  const finance = slug === "audit-log-finance";
  const seen: AdminAccess = finance ? { ...access, role: "finance_admin", permissions: PREVIEW.finance_admin } : access;
  const areas = visibleAreas(seen);
  const items = empty
    ? []
    : demoAuditEvents(now).filter((e) => areas.includes(e.area)).map((e) => (finance ? { ...e, request: null } : e));
  const total = empty ? 0 : finance ? items.length : DEMO_AUDIT_OVERVIEW.total;
  return (
    <>
      <AuditHeading />
      {failed ? (
        <ListError title={ADMIN_TEXT.auditLog.figures.error} text={ADMIN_TEXT.errors.loadText} />
      ) : (
        <AuditFigures
          overview={
            empty
              ? { total: 0, activeAdmins: 0, succeeded: 0, notSucceeded: 0, securityAlerts: 0 }
              : { ...DEMO_AUDIT_OVERVIEW, securityAlerts: finance ? null : DEMO_AUDIT_OVERVIEW.securityAlerts }
          }
          from={filters.from}
          to={filters.to}
        />
      )}
      <AuditTable
        result={failed ? null : { items, total, page: 1, totalPages: Math.max(1, Math.ceil(total / 20)) }}
        filters={filters}
        access={seen}
        path={path}
      />
      {failed && <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />}
    </>
  );
}

/** The Notifications Center, or null for the other previews. Reading and archiving need a real admin. */
function notificationsPreview(
  slug: string,
  path: string,
  sp: Record<string, string | string[] | undefined>,
  now: Date,
  access: AdminAccess,
): ReactNode {
  if (!slug.startsWith("notifications")) return null;
  if (slug === "notifications-loading") {
    return (
      <>
        <NotificationsHeading />
        <NotificationFiguresSkeleton />
        <NotificationsWorkspace open={false} list={<NotificationListSkeleton />} details={<NotificationDetailsSkeleton />} preferences={null} />
      </>
    );
  }
  const failed = slug === "notifications-failed";
  // As in the database: only the categories of the role.
  const seen: AdminAccess = slug === "notifications-finance" ? { ...access, role: "finance_admin", permissions: PREVIEW.finance_admin } : access;
  const filters = readNotificationFilters(sp);
  const all = slug === "notifications-empty" ? [] : demoNotifications(now).filter((n) => visibleCategories(seen).includes(n.category));
  const items = all.filter(
    (n) =>
      (!filters.category || n.category === filters.category) &&
      (!filters.priority || n.priority === filters.priority) &&
      (!filters.state || (filters.state === "archived" ? n.archived : n.read === (filters.state === "read"))),
  );
  const whole = all.length === demoNotifications(now).length;
  const overview = failed
    ? null
    : whole
      ? DEMO_NOTIFICATION_OVERVIEW
      : {
          unread: all.filter((n) => !n.read).length,
          total: all.length,
          today: all.length,
          newestId: all[0]?.id ?? null,
          categories: Object.fromEntries(visibleCategories(seen).map((c) => [c, all.filter((n) => n.category === c).length])),
          health: { passed: 3, run: 4, skipped: 0, failed: null },
        };
  const total = whole && items.length === all.length ? DEMO_NOTIFICATION_OVERVIEW.total : items.length;
  const openId = openIdFromParam(sp.open);
  const found = all.find((n) => n.id === openId);
  return (
    <>
      <NotificationsHeading markAll={overview && <MarkAllButton newestId={overview.newestId} unread={overview.unread} />} />
      <NotificationFigures overview={overview} />
      <NotificationsWorkspace
        open={openId !== null}
        list={
          <NotificationList
            result={
              failed
                ? null
                : { items: items.slice(0, NOTIFICATIONS_PAGE_SIZE), total, page: 1, totalPages: Math.max(1, Math.ceil(total / NOTIFICATIONS_PAGE_SIZE)) }
            }
            overview={overview} filters={filters} page={1} openId={openId} access={seen} path={path} now={now}
          />
        }
        details={
          <NotificationDetails
            detail={openId === null ? undefined : failed ? "error" : found ? demoNotificationDetail(found) : null}
            access={seen}
            closeHref={notificationsHref(path, filters)}
            now={now}
          />
        }
        preferences={<PreferencesCard access={seen} />}
      />
    </>
  );
}

/** The Support Center and the customer's support pages, or null. Sending and saving need a real account. */
function supportPreview(
  slug: string,
  path: string,
  sp: Record<string, string | string[] | undefined>,
  now: Date,
  access: AdminAccess,
): ReactNode {
  if (!slug.startsWith("support")) return null;
  const openId = ticketIdFromParam(sp.ticket);
  if (slug.startsWith("support-customer")) {
    const mine = slug === "support-customer-empty" ? [] : demoMyTickets(now);
    const open = mine.find((k) => k.id === openId);
    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
        <h1 className="text-h2">{open ? `${ticketCode(open.id)} ${open.subject}` : SUPPORT_TEXT.customer.title}</h1>
        {open ? (
          <MyTicketView ticket={demoMyTicket(open)} send={replyToMyTicket} />
        ) : (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <Card>
              <RequestForm payments={[{ value: "demo", label: "Demo payment" }]} workers={[]} />
            </Card>
            <MyTicketList tickets={mine} />
          </div>
        )}
      </main>
    );
  }
  if (slug === "support-new") return <CreateTicketView customer={{ id: "user_demo", fullName: "Demo Customer", email: "customer@example.com" }} search="" found={undefined} path={path} />;
  if (slug === "support-loading") {
    return (
      <>
        <SupportHeading mayCreate={null} />
        <SupportFiguresSkeleton />
        <SupportWorkspace open={false} list={<TicketListSkeleton />} details={<TicketDetailsSkeleton />} />
      </>
    );
  }
  const failed = slug === "support-failed";
  const role = slug === "support-finance" ? "finance_admin" : slug === "support-admin" ? "admin" : null;
  const seen: AdminAccess = role ? { ...access, role, permissions: PREVIEW[role] } : access;
  const filters = readTicketFilters(sp);
  const all = slug === "support-empty" ? [] : demoTickets(now).filter((k) => handledCategories(seen).includes(k.category));
  const items = all.filter(
    (k) =>
      (!filters.category || k.category === filters.category) &&
      (!filters.priority || k.priority === filters.priority) &&
      (!filters.state || k.status === filters.state) &&
      k.subject.toLowerCase().includes(filters.q.toLowerCase()),
  );
  const overview = failed
    ? null
    : slug === "support-empty"
      ? { ...DEMO_SUPPORT_OVERVIEW, total: 0, open: 0, inProgress: 0, pending: 0, finished: 0, high: 0, complaints: 0, createdChange: null, finishedChange: null }
      : DEMO_SUPPORT_OVERVIEW;
  const total = items.length === TICKETS_PAGE_SIZE ? DEMO_SUPPORT_OVERVIEW.total : items.length;
  const found = all.find((k) => k.id === openId);
  return (
    <>
      <SupportHeading mayCreate={can(seen, "customers") && <NewTicketButton />} />
      <SupportFigures overview={overview} path={path} />
      <SupportWorkspace
        open={openId !== null}
        list={
          <TicketList
            result={failed ? null : { items, total, page: 1, totalPages: Math.max(1, Math.ceil(total / TICKETS_PAGE_SIZE)) }}
            overview={overview} filters={filters} page={1} openId={openId} access={seen} path={path}
          />
        }
        details={
          <TicketDetails
            ticket={openId === null ? undefined : failed ? "error" : found ? demoTicket(found, seen.permissions) : null}
            handlers={DEMO_TICKET_HANDLERS} payments={demoTicketPayments(now)} access={seen} closeHref={ticketsHref(path, filters)} send={replyToTicket}
          />
        }
      />
    </>
  );
}

/** The transaction screens, or null for the other previews. Saving and exporting need a real admin. */
function paymentsPreview(
  slug: string,
  path: string,
  sp: Record<string, string | string[] | undefined>,
  period: Period,
  today: string,
  now: Date,
  access: AdminAccess,
): ReactNode {
  if (slug.startsWith("payments")) {
    const filters = readPaymentFilters(sp);
    const empty = slug === "payments-empty";
    const items = empty ? [] : demoPayments(now);
    return (
      <>
        <PaymentsHeading
          picker={<RangePicker period={period} today={today} path={path} keep={paymentFilterParams(filters)} />}
        />
        {slug === "payments-loading" ? (
          <>
            <PaymentFiguresSkeleton />
            <PaymentTableSkeleton />
          </>
        ) : (
          <>
            <PaymentFigures analytics={demoPaymentAnalytics(period, empty)} period={period} filters={filters} path={path} />
            <PaymentTable
              path={path}
              period={period}
              filters={filters}
              providers={empty ? [] : DEMO_PAYMENT_PROVIDERS}
              result={{ items, total: empty ? 0 : 2486, page: filters.page, totalPages: empty ? 1 : 125 }}
            />
          </>
        )}
      </>
    );
  }
  const state = (
    { payment: "refundable", "payment-review": "review", "payment-pending": "pending", "payment-refunded": "refunded" } as const
  )[slug];
  if (!state) return null;
  return (
    <>
      <BackToPayments />
      <PaymentDetail {...demoPaymentDetail(state, now)} access={access} />
    </>
  );
}

/** The Settings tabs, or null for the other previews. Saving needs a real admin. */
function settingsPreview(slug: string, now: Date, access: AdminAccess): ReactNode {
  if (!slug.startsWith("settings-")) return null;
  const { providers, check } = demoProviderStatus(now);
  const { people, twoFactor } = demoAdmins();
  const problems = slug === "settings-problems";
  const system = demoSystemStatus(now, problems ? 1 : 0);
  const server = problems ? null : check;
  const health = systemHealth(system, server);
  const backups = "https://supabase.com/dashboard";
  const tabs: Record<string, ReactNode> = {
    general: (
      <GeneralTab
        settings={demoAdminSettings(now)}
        providers={providers}
        notifications={DEMO_NOTIFICATION_PREFERENCES}
        build={{ version: "0.1.0 (abc1234)", date: "2026-12-25", environment: "development" }}
        backupsUrl={backups}
      />
    ),
    admins: (
      <AdminsTab
        people={people}
        twoFactor={twoFactor}
        roles={ADMIN_ROLES.map((role) => ({ role, permissions: PREVIEW[role] }))}
      />
    ),
    categories: <CategoriesTab categories={DEMO_SETTINGS_CATEGORIES} />,
    pricing: (
      <PricingTab
        rules={DEMO_PRICE_RULES}
        history={{ items: demoPriceChanges(now), total: 64, page: 2, totalPages: 4 }}
        path="/design-system/admin/settings-pricing"
      />
    ),
    payments: <PaymentsTab providers={providers} check={check} canEdit />,
    "payments-empty": <PaymentsTab providers={[]} check={check} canEdit={false} />,
    notifications: (
      <NotificationsTab
        settings={DEMO_NOTIFICATION_PREFERENCES}
        categories={visibleCategories(access)}
      />
    ),
    security: (
      <SecurityTab
        required={false}
        usedSecondFactor={false}
        people={people}
        signIns={demoSignIns(now)}
        changes={demoAdminActivity(now).filter((e) => e.area === "role" || e.area === "settings")}
        access={access}
        now={now}
      />
    ),
    system: <SystemTab system={system} server={server} health={health} failedJobs={[]} backupsUrl={backups} now={now} />,
    problems: (
      <SystemTab
        system={system}
        server={server}
        health={health}
        failedJobs={[
          { id: 1, kind: "r2_delete_public", subject: null, attempts: 8, lastError: "R2 answered 503", updatedAt: now.toISOString() },
        ]}
        backupsUrl={null}
        now={now}
      />
    ),
    loading: <SettingsSkeleton />,
  };
  return (
    <>
      <SettingsHeading status={<StatusPill health={health} />} />
      <SettingsTabs tabs={visibleTabs(access)} base="/design-system/admin/settings-" />
      {tabs[slug.slice("settings-".length)] ?? <SettingsError />}
    </>
  );
}

/** The report screens, or null for the other previews. Exporting needs a real admin. */
function reportsPreview(
  slug: string,
  path: string,
  sp: Record<string, string | string[] | undefined>,
  period: Period,
  today: string,
  now: Date,
): ReactNode {
  if (!slug.startsWith("reports")) return null;
  const empty = slug === "reports-empty";
  const exports = empty ? [] : demoReportExports(now);
  if (slug === "reports-history") {
    return (
      <>
        <h1 className="text-h2">{ADMIN_TEXT.reports.history.title}</h1>
        <ReportHistory result={{ items: exports, total: 46, page: 1, totalPages: 3 }} options={demoReportFilterOptions()} path={path} />
      </>
    );
  }
  const filters = readReportFilters(sp);
  const place = { path, period, filters };
  const page = <T,>(items: T[], total: number) => ({ items, total, page: filters.page, totalPages: Math.max(1, Math.ceil(total / 20)) });
  return (
    <>
      <ReportsHeading
        actions={
          <>
            <RangePicker period={period} today={today} path={path} keep={reportFilterParams({ ...filters, page: 1 })} />
            <ExportMenu params={exportParams(period, filters)} />
          </>
        }
      />
      {slug === "reports-loading" ? (
        <>
          <ControlsSkeleton />
          <ReportSkeleton />
        </>
      ) : (
        <>
          <ReportTabs {...place} />
          <Card padding="md">
            <ReportFilters {...place} options={demoReportFilterOptions()} />
          </Card>
          <ReportBody {...place} report={demoReport(filters.report, period, empty)} recent={<RecentReports exports={exports.slice(0, 3)} />} />
          {filters.report === "workers" && <WorkerList {...place} result={page(empty ? [] : demoReportWorkers(), empty ? 0 : 64)} />}
          {filters.report === "payments" && <PaymentList {...place} result={page(empty ? [] : demoReportPayments(now), empty ? 0 : 248)} />}
        </>
      )}
    </>
  );
}

/** The Worker Management screens, or null for the other previews. Saving needs a real admin. */
function workersPreview(slug: string, path: string, sp: Record<string, string | string[] | undefined>): ReactNode {
  if (slug.startsWith("workers")) {
    const items = slug === "workers" ? [...DEMO_ADMIN_WORKER_LIST] : [];
    return (
      <>
        <WorkersHeading />
        {slug === "workers-loading" ? (
          <WorkersSkeleton />
        ) : (
          <WorkersView
            path={path}
            filters={readWorkerFilters(sp)}
            counts={DEMO_WORKER_COUNTS}
            categories={DEMO_ADMIN_CATEGORIES}
            locations={DEMO_WORKER_LOCATIONS}
            result={{ items, total: items.length ? 1248 : 0, page: readWorkerFilters(sp).page, totalPages: items.length ? 63 : 1 }}
          />
        )}
      </>
    );
  }
  if (slug === "worker-new") {
    return (
      <>
        <BackToWorkers />
        <WorkerFormHeading />
        <WorkerForm categories={DEMO_FORM_CATEGORIES} prices={DEMO_PRICE_RULES} />
      </>
    );
  }
  if (slug === "worker-loading") {
    return (
      <>
        <WorkerDetailSkeleton />
        <WorkerFormSkeleton />
      </>
    );
  }
  if (!slug.startsWith("worker")) return null;
  const worker = demoAdminWorker(
    slug === "worker-verified" ? "verified" : slug === "worker-suspended" ? "suspended" : "pending",
  );
  if (slug === "worker-preview") return <WorkerPreview worker={worker} />;
  if (slug === "worker-edit") {
    return (
      <>
        <BackToWorkers />
        <WorkerFormHeading editing text={ADMIN_TEXT.form.editText(worker.displayName, workerCode(worker.workerNumber))} />
        <WorkerForm
          worker={{ id: worker.id, status: worker.verificationStatus, consentOn: "1 December 2026", firstPublishedAt: worker.firstPublishedAt, photos: worker.photos }}
          values={workerFormValues(worker)}
          categories={DEMO_FORM_CATEGORIES}
          prices={DEMO_PRICE_RULES}
        />
      </>
    );
  }
  return (
    <>
      <BackToWorkers />
      <WorkerDetail worker={worker} history={DEMO_WORKER_HISTORY} categoryActive />
    </>
  );
}
