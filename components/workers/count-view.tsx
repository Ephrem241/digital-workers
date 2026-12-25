"use client";

import { useEffect } from "react";
import { ROUTES } from "@/lib/constants";
import { viewKey } from "@/lib/profile-views";

/**
 * Counts that this profile was opened, once per tab. An effect runs only on a
 * page somebody really opened; a prefetched link never runs one. Failures are
 * silent: the page does not depend on it.
 */
export function CountView({ workerId }: { workerId: string }) {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(viewKey(workerId))) return;
      sessionStorage.setItem(viewKey(workerId), "1");
    } catch {
      // Without storage it still counts; only repeats are not noticed.
    }
    fetch(ROUTES.workerView(workerId), { method: "POST", keepalive: true }).catch(() => {});
  }, [workerId]);
  return null;
}
