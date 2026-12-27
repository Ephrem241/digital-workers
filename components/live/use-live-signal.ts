"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useAuth } from "@clerk/nextjs";
import { listenTo } from "@/lib/services/live-signal";

/** At most one update a second, however many signals arrive. */
const PAUSE_MS = 1000;

/**
 * Runs `onChange` when something changed on a Realtime topic. A hidden tab
 * waits until it is shown. While the live connection is down, coming back to
 * the tab runs it too. `onChange` returns false when it could not update, to
 * try again when the tab is next shown.
 */
export function useLiveSignal(topicFor: (userId: string) => string, onChange: () => void | Promise<void | boolean>) {
  const { userId, getToken } = useAuth();
  const topic = userId ? topicFor(userId) : null;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const missed = useRef(false);
  const live = useRef(false);

  const update = useEffectEvent(async () => {
    if (document.hidden) {
      missed.current = true;
      return;
    }
    missed.current = false;
    if ((await onChange()) === false) missed.current = true;
  });
  const token = useEffectEvent(() => getToken());

  useEffect(() => {
    if (!userId || !topic) return;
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
    listenTo({
      userId,
      topic,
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
  }, [userId, topic]);
}
