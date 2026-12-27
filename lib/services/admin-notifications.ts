import "server-only";
import { cache } from "react";
import { pageOffset, toPage, type Page } from "@/lib/account";
import { ethiopianToday } from "@/lib/admin-dashboard";
import {
  BELL_SIZE,
  isPreferences,
  notificationArgs,
  notificationDetailFromJson,
  notificationFromRow,
  notificationOverviewFromJson,
  NOTIFICATIONS_PAGE_SIZE,
  type AdminNotification,
  type NotificationDetail,
  type NotificationFilters,
  type NotificationOverview,
  type NotificationPreferences,
  type NotificationRow,
} from "@/lib/admin-notifications";
import { ROUTES } from "@/lib/constants";
import { getAdminAccess, requireAdmin } from "./admin";

/*
 * An admin's own notifications (spec 0018). Every admin role may open them;
 * the database returns only the caller's, and only the categories their role
 * covers now. Never cache anything from this file across requests.
 */

type ListRow = NotificationRow & { total_count: number };
const path = ROUTES.adminNotifications;

/** One page. null when it could not be loaded. */
export async function listNotifications(filters: NotificationFilters, page: number): Promise<Page<AdminNotification> | null> {
  const { supabase } = await requireAdmin(path, null);
  const { data, error } = await supabase.rpc("admin_list_notifications", {
    ...notificationArgs(filters, ethiopianToday(new Date())),
    p_limit: NOTIFICATIONS_PAGE_SIZE,
    p_offset: pageOffset(page, NOTIFICATIONS_PAGE_SIZE),
  });
  if (error) return null;
  return toPage(data as ListRow[] | null, page, notificationFromRow, NOTIFICATIONS_PAGE_SIZE);
}

/** null when it does not exist, belongs to someone else or the role no longer covers it. */
export async function getNotification(id: number): Promise<NotificationDetail | null | "error"> {
  const { supabase } = await requireAdmin(path, null);
  const { data, error } = await supabase.rpc("admin_get_notification", { p_id: id });
  if (error) return error.code === "P0002" ? null : "error";
  return notificationDetailFromJson(data) ?? "error";
}

/** Shared by the heading, the figures and the tabs of one request. */
export const getNotificationOverview = cache(async (): Promise<NotificationOverview | null> => {
  const { supabase } = await requireAdmin(path, null);
  const { data, error } = await supabase.rpc("admin_notification_overview");
  return error ? null : notificationOverviewFromJson(data);
});

/** The newest unread ones for the bell. null when they could not be read, or access is blocked. */
export async function getUnreadNotifications(): Promise<{ items: AdminNotification[]; unread: number } | null> {
  // The bell is on every admin page, also where a blocked admin lands: never redirect from here.
  const access = await getAdminAccess();
  if (!access || access.blocked) return null;
  const { supabase } = await requireAdmin(ROUTES.admin, null);
  const { data, error } = await supabase.rpc("admin_list_notifications", { p_state: "unread", p_limit: BELL_SIZE });
  if (error) return null;
  const { items, total } = toPage(data as ListRow[] | null, 1, notificationFromRow, BELL_SIZE);
  return { items, unread: total };
}

export async function getNotificationPreferences(): Promise<NotificationPreferences | null> {
  const { supabase } = await requireAdmin(ROUTES.adminSettingsTab("notifications"), null);
  const { data, error } = await supabase.rpc("admin_get_notification_preferences");
  const row = (data as unknown[] | null)?.[0];
  return !error && isPreferences(row) ? row : null;
}
