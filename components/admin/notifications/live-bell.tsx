"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import type { BellData } from "@/lib/admin-notifications";
import { ROUTES } from "@/lib/constants";
import { listenForNotifications } from "@/lib/services/notification-signal";
import { NotificationsBell } from "./bell";

/** At most one update a second, however many signals arrive. */
const PAUSE_MS = 1000;

/**
 * The bell, kept up to date (spec 0018). A signal carries no content: the
 * Notifications page reads itself again, any other page only the bell, so a
 * form being filled in is never reset. A hidden tab waits until it is shown.
 * While the live connection is down, coming back to the tab updates it.
 */
export function LiveBell({ data }: { data: BellData | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const { userId, getToken } = useAuth();
  const [shown, setShown] = useState(data);
  const [from, setFrom] = useState(data);
  // What the server renders later is newer than what was fetched before.
  if (from !== data) {
    setFrom(data);
    setShown(data);
  }

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const missed = useRef(false);
  const live = useRef(false);

  const update = useEffectEvent(async () => {
    if (document.hidden) {
      missed.current = true;
      return;
    }
    missed.current = false;
    if (pathname === ROUTES.adminNotifications) return router.refresh();
    try {
      const response = await fetch(ROUTES.adminNotificationsUnread, { cache: "no-store" });
      if (response.ok) setShown((await response.json()) as BellData);
    } catch {
      missed.current = true; // Offline: try again when the tab is next shown.
    }
  });
  const token = useEffectEvent(() => getToken());

  useEffect(() => {
    if (!userId) return;
    let stop: (() => void) | undefined;
    let ended = false;
    let dropped = false;
    const soon = () => {
      timer.current ??= setTimeout(() => {
        timer.current = undefined;
        void update();
      }, PAUSE_MS);
    };
    const onVisible = () => {
      if (!document.hidden && (missed.current || !live.current)) soon();
    };
    document.addEventListener("visibilitychange", onVisible);
    listenForNotifications({
      userId,
      getToken: () => token(),
      onSignal: soon,
      onLive: (now) => {
        live.current = now;
        // Something may have happened while it was down.
        if (now && dropped) soon();
        dropped = !now;
      },
    }).then(
      (end) => {
        if (ended) end();
        else stop = end;
      },
      () => {}, // No live updates; coming back to the tab still updates.
    );
    return () => {
      ended = true;
      stop?.();
      live.current = false;
      clearTimeout(timer.current);
      timer.current = undefined;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId]);

  return <NotificationsBell data={shown} />;
}
