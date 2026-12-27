"use client";

import { useEffect } from "react";

/** Marks the conversation read up to the newest message shown, whenever a newer one appears. */
export function MarkRead({ ticketId, upTo, mark }: { ticketId: number; upTo: number; mark: (id: number, upTo: number) => Promise<void> }) {
  useEffect(() => {
    if (upTo === 0) return;
    const read = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", read);
      // Nothing to tell anyone if this fails: it just stays unread.
      mark(ticketId, upTo).catch(() => {});
    };
    // A message that arrives in a hidden tab was not read yet.
    document.addEventListener("visibilitychange", read);
    read();
    return () => document.removeEventListener("visibilitychange", read);
  }, [ticketId, upTo, mark]);
  return null;
}
