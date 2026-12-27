"use client";

import { useEffect } from "react";
import { TICKET_DETAILS_ID, TICKET_LIST_ID } from "./ticket-row-ids";

/**
 * On small screens the ticket takes the place of the list, so the focus goes
 * to its heading, and back to its row when it closes.
 */
export function TicketFocus({ id }: { id: number }) {
  useEffect(() => {
    if (!window.matchMedia("(min-width: 80rem)").matches) document.getElementById(TICKET_DETAILS_ID)?.focus();
    return () => {
      requestAnimationFrame(() => {
        // Only when the focus was lost with the closed panel.
        if (document.activeElement !== document.body) return;
        // The table and the cards both have a link; one of them is hidden.
        const row = [...document.querySelectorAll<HTMLElement>(`[data-ticket="${id}"]`)].find((e) => e.offsetParent);
        (row ?? document.getElementById(TICKET_LIST_ID))?.focus();
      });
    };
  }, [id]);
  return null;
}
