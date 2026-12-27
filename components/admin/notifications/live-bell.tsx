"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useLiveSignal } from "@/components/live/use-live-signal";
import type { BellData } from "@/lib/admin-notifications";
import { ROUTES } from "@/lib/constants";
import { NotificationsBell } from "./bell";

/**
 * The bell, kept up to date (spec 0018). A signal carries no content: the
 * Notifications page reads itself again, any other page only the bell, so a
 * form being filled in is never reset.
 */
export function LiveBell({ data }: { data: BellData | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const [shown, setShown] = useState(data);
  const [from, setFrom] = useState(data);
  // What the server renders later is newer than what was fetched before.
  if (from !== data) {
    setFrom(data);
    setShown(data);
  }

  useLiveSignal(
    (userId) => `admin-notifications:${userId}`,
    async () => {
      if (pathname === ROUTES.adminNotifications) return router.refresh();
      try {
        const response = await fetch(ROUTES.adminNotificationsUnread, { cache: "no-store" });
        if (response.ok) setShown((await response.json()) as BellData);
      } catch {
        return false; // Offline.
      }
    },
  );

  return <NotificationsBell data={shown} />;
}
