"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

/** Move focus to an element that stays on the page (a heading with tabIndex -1). */
export function focusById(...ids: string[]) {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) {
      el.focus({ preventScroll: true });
      return;
    }
  }
}

/**
 * A link that disappears once followed (for example "remove from
 * comparison"), so focus moves to `focusId` instead of being lost.
 */
export function FocusLink({ focusId, ...props }: ComponentProps<typeof Link> & { focusId: string }) {
  return <Link scroll={false} {...props} onNavigate={() => focusById(focusId)} />;
}
