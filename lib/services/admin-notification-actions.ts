"use server";

import { refresh } from "next/cache";
import { adminErrorKind, type AdminFormState } from "@/lib/admin";
import { isPreferences, NOTIFICATION_CATEGORIES, type NotificationCategory, type NotificationPreferences } from "@/lib/admin-notifications";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";

/*
 * Writes to an admin's own notifications (spec 0018). None takes an admin id:
 * the database uses the caller's, and answers "not found" for anyone else's.
 */

const T = ADMIN_TEXT;
const path = ROUTES.adminNotifications;

const failed = (message: string): AdminFormState => ({ status: "error", message });
const isId = (id: unknown): id is number => Number.isSafeInteger(id) && (id as number) > 0;

function result(error: { code?: string } | null, message?: string): AdminFormState {
  if (error) return failed(T.errors[adminErrorKind(error.code)]);
  refresh();
  return { status: "success", message };
}

export async function markNotification(id: number, read: boolean): Promise<AdminFormState> {
  if (!isId(id) || typeof read !== "boolean") return failed(T.errors.invalid);
  const { supabase } = await requireAdmin(path, null);
  const { error } = await supabase.rpc("admin_mark_notifications_read", { p_ids: [id], p_read: read });
  return result(error, read ? undefined : T.notifications.detail.markedUnread);
}

/** `upTo` is the newest notification the admin was shown, so one that arrives later stays unread. */
export async function markAllNotifications(upTo: number, category: NotificationCategory | null): Promise<AdminFormState> {
  if (!isId(upTo) || (category !== null && !NOTIFICATION_CATEGORIES.includes(category))) return failed(T.errors.invalid);
  const { supabase } = await requireAdmin(path, null);
  const { error } = await supabase.rpc("admin_mark_all_notifications_read", { p_upto: upTo, p_category: category });
  return result(error, T.notifications.markedAll);
}

export async function archiveNotification(id: number, archived: boolean): Promise<AdminFormState> {
  if (!isId(id) || typeof archived !== "boolean") return failed(T.errors.invalid);
  const { supabase } = await requireAdmin(path, null);
  const { error } = await supabase.rpc("admin_archive_notification", { p_id: id, p_archived: archived });
  return result(error, archived ? T.notifications.detail.archived : T.notifications.detail.restored);
}

/** Security is not part of this: nobody can turn it off. */
export async function saveNotificationPreferences(next: NotificationPreferences): Promise<AdminFormState> {
  if (!isPreferences(next)) return failed(T.errors.invalid);
  const { supabase } = await requireAdmin(ROUTES.adminSettingsTab("notifications"), null);
  const { error } = await supabase.rpc("admin_save_notification_preferences", {
    p_system: next.system,
    p_payments: next.payments,
    p_workers: next.workers,
    p_customers: next.customers,
    p_support: next.support,
  });
  return result(error, T.settings.notifications.saved);
}
