import "server-only";
import { cache } from "react";
import { pageOffset, toPage, type Page } from "@/lib/account";
import {
  customerError,
  isTicketId,
  MY_TICKETS_PAGE_SIZE,
  myTicketFromJson,
  myTicketFromRow,
  type MyTicket,
  type MyTicketDetail,
  type MyTicketRow,
} from "@/lib/support";
import { createClient } from "@/lib/supabase/server";
import type { ListResult } from "./account";

/*
 * A customer's own support tickets (spec 0019). The database returns only the
 * caller's, without notes, priority, assignee or an admin's name. Never cache
 * anything from this file; call it inside <Suspense>.
 */

export async function listMyTickets(page: number): Promise<ListResult<MyTicket>> {
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };
  const { data, error } = await supabase.rpc("list_my_tickets", {
    p_limit: MY_TICKETS_PAGE_SIZE,
    p_offset: pageOffset(page, MY_TICKETS_PAGE_SIZE),
  });
  if (error) return { kind: error.code === "42501" ? "signed-out" : "error" };
  return { kind: "ok", page: toPage<MyTicketRow, MyTicket>(data as MyTicketRow[] | null, page, myTicketFromRow, MY_TICKETS_PAGE_SIZE) satisfies Page<MyTicket> };
}

/** Tickets with a reply the customer has not read. 0 when it cannot be read: the menu then shows no count. */
export const countUnreadTickets = cache(async (): Promise<number> => {
  const supabase = await createClient();
  if (!supabase) return 0;
  const { data, error } = await supabase.rpc("my_unread_ticket_count");
  return !error && Number.isSafeInteger(data) && data > 0 ? data : 0;
});

export type MyTicketResult = { kind: "ok"; ticket: MyTicketDetail } | { kind: "signed-out" | "not-found" | "error" };

/** Someone else's ticket and an unknown number both answer "not-found". */
export async function getMyTicket(id: number | null): Promise<MyTicketResult> {
  if (!isTicketId(id)) return { kind: "not-found" };
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };
  const { data, error } = await supabase.rpc("get_my_ticket", { p_id: id });
  if (error) {
    const kind = customerError(error.code);
    return { kind: kind === "signedOut" ? "signed-out" : kind === "notFound" ? "not-found" : "error" };
  }
  const ticket = myTicketFromJson(data);
  return ticket ? { kind: "ok", ticket } : { kind: "error" };
}
