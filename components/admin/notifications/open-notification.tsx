"use client";

import { useEffect, type ReactNode } from "react";
import { markNotification } from "@/lib/services/admin-notification-actions";
import { NOTIFICATION_LIST_ID, notificationRowId } from "./row-ids";

/**
 * Opening a notification marks it read, once. On small screens it takes the
 * place of the list, so the focus goes to its heading, and back to the row
 * when it closes.
 */
export function OpenNotification({ id, read, children }: { id: number; read: boolean; children: ReactNode }) {
  useEffect(() => {
    // Nothing to tell the admin if this fails: it just stays unread.
    if (!read) markNotification(id, true).catch(() => {});
    if (!window.matchMedia("(min-width: 80rem)").matches) document.getElementById("notification-details")?.focus();
    return () => {
      requestAnimationFrame(() => {
        // Only when the focus was lost with the closed panel.
        if (document.activeElement !== document.body) return;
        (document.getElementById(notificationRowId(id)) ?? document.getElementById(NOTIFICATION_LIST_ID))?.focus();
      });
    };
    // Not on `read`: "Mark as unread" must not mark it read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return children;
}
