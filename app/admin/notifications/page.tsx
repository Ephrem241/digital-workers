import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { NotificationFigures, NotificationFiguresSkeleton } from "@/components/admin/notifications/figures";
import { NotificationsHeading } from "@/components/admin/notifications/heading";
import { MarkAllButton } from "@/components/admin/notifications/mark-all-button";
import { NotificationDetails, NotificationDetailsSkeleton } from "@/components/admin/notifications/notification-details";
import { NotificationList, NotificationListSkeleton } from "@/components/admin/notifications/notification-list";
import { PreferencesCard } from "@/components/admin/notifications/preferences-card";
import { NotificationsWorkspace } from "@/components/admin/notifications/workspace";
import { pageFromParam } from "@/lib/account";
import type { AdminAccess } from "@/lib/admin-access";
import { notificationsHref, openIdFromParam, readNotificationFilters, type NotificationFilters } from "@/lib/admin-notifications";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";
import { getNotification, getNotificationOverview, listNotifications } from "@/lib/services/admin-notifications";

export const metadata: Metadata = { title: ADMIN_TEXT.notifications.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
type View = { filters: NotificationFilters; page: number; openId: number | null; access: AdminAccess };

const path = ROUTES.adminNotifications;

/**
 * Open to every admin role; the database returns only the admin's own
 * notifications (spec 0018). The figures, the list and the details load
 * apart, so one can fail while the others still work.
 */
export default function AdminNotificationsPage({ searchParams }: Props) {
  return (
    <>
      <NotificationsHeading
        markAll={
          <Suspense fallback={null}>
            <MarkAll />
          </Suspense>
        }
      />
      <Suspense fallback={<NotificationFiguresSkeleton />}>
        <Figures />
      </Suspense>
      <Suspense
        fallback={<NotificationsWorkspace open={false} list={<NotificationListSkeleton />} details={<NotificationDetailsSkeleton />} preferences={null} />}
      >
        <Workspace searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MarkAll() {
  const overview = await getNotificationOverview();
  return overview && <MarkAllButton newestId={overview.newestId} unread={overview.unread} />;
}

async function Figures() {
  return <NotificationFigures overview={await getNotificationOverview()} />;
}

async function Workspace({ searchParams }: Props) {
  const [sp, { access }] = await Promise.all([searchParams, requireAdmin(path, null)]);
  const view: View = { filters: readNotificationFilters(sp), page: pageFromParam(sp.page), openId: openIdFromParam(sp.open), access };
  return (
    <NotificationsWorkspace
      open={view.openId !== null}
      list={
        <Suspense fallback={<NotificationListSkeleton />}>
          <List {...view} />
        </Suspense>
      }
      details={
        <Suspense key={view.openId} fallback={<NotificationDetailsSkeleton open={view.openId !== null} />}>
          <Details {...view} />
        </Suspense>
      }
      preferences={<PreferencesCard access={access} />}
    />
  );
}

async function List({ filters, page, openId, access }: View) {
  const [result, overview] = await Promise.all([listNotifications(filters, page), getNotificationOverview()]);
  // Past the last page, for example after archiving the only one on it.
  if (result?.total === 0 && page > 1) redirect(notificationsHref(path, filters, { open: openId }));
  return (
    <NotificationList
      result={result} overview={overview} filters={filters} page={page} openId={openId} access={access} path={path} now={new Date()}
    />
  );
}

async function Details({ filters, page, openId, access }: View) {
  const detail = openId === null ? undefined : await getNotification(openId);
  return <NotificationDetails detail={detail} access={access} closeHref={notificationsHref(path, filters, { page })} now={new Date()} />;
}
