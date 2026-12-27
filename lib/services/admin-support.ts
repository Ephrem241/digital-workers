import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { pageOffset, toPage, type Page } from "@/lib/account";
import { ROUTES } from "@/lib/constants";
import {
  adminTicketFromJson,
  mayUseSupport,
  supportOverviewFromJson,
  ticketArgs,
  ticketFromRow,
  TICKETS_PAGE_SIZE,
  type AdminTicket,
  type SupportOverview,
  type TicketFilters,
  type TicketHandler,
  type TicketListItem,
  type TicketListRow,
  type TicketPayment,
} from "@/lib/support";
import { reportDenied, requireAdmin } from "./admin";

/*
 * The Support Center's reads (spec 0019). `customers` covers every ticket and
 * `finance` only the money categories; the database decides per ticket. Never
 * cache anything from this file across requests.
 */

/** For the Support pages: either permission is enough. */
export async function requireSupport() {
  const session = await requireAdmin(ROUTES.adminSupport, null);
  if (!mayUseSupport(session.access)) {
    reportDenied(session.supabase, "customers");
    redirect(ROUTES.adminNoAccess);
  }
  return session;
}

/** Shared by the figures, the tabs and the assignee filter of one request. */
export const getSupportOverview = cache(async (): Promise<SupportOverview | null> => {
  const { supabase } = await requireSupport();
  const { data, error } = await supabase.rpc("admin_support_overview");
  return error ? null : supportOverviewFromJson(data);
});

/** One page. null when it could not be loaded. */
export async function listTickets(filters: TicketFilters, page: number): Promise<Page<TicketListItem> | null> {
  const { supabase } = await requireSupport();
  const { data, error } = await supabase.rpc("admin_list_tickets", {
    ...ticketArgs(filters),
    p_limit: TICKETS_PAGE_SIZE,
    p_offset: pageOffset(page, TICKETS_PAGE_SIZE),
  });
  if (error) return null;
  return toPage(data as TicketListRow[] | null, page, ticketFromRow, TICKETS_PAGE_SIZE);
}

/** null when it does not exist or this role may not see it. */
export async function getTicket(id: number): Promise<AdminTicket | null | "error"> {
  const { supabase } = await requireSupport();
  const { data, error } = await supabase.rpc("admin_get_ticket", { p_id: id });
  if (error) return error.code === "P0002" ? null : "error";
  return adminTicketFromJson(data) ?? "error";
}

/** Who the ticket can be assigned to. null when the list could not be read. */
export async function listTicketHandlers(id: number): Promise<TicketHandler[] | null> {
  const { supabase } = await requireSupport();
  const { data, error } = await supabase.rpc("admin_list_ticket_handlers", { p_id: id });
  if (error) return null;
  return ((data ?? []) as { id: string; full_name: string | null; role: string }[]).map((h) => ({ id: h.id, name: h.full_name ?? "", role: h.role }));
}

/** The customer's payments to choose from. Needs `finance`. */
export async function listTicketPayments(id: number): Promise<TicketPayment[] | null> {
  const { supabase } = await requireSupport();
  const { data, error } = await supabase.rpc("admin_list_ticket_payments", { p_id: id });
  if (error) return null;
  return ((data ?? []) as { payment_id: string; created_at: string; amount_santim: number; status: string; worker_name: string | null }[]).map((p) => ({
    id: p.payment_id,
    createdAt: p.created_at,
    amountSantim: p.amount_santim,
    status: p.status,
    workerName: p.worker_name,
  }));
}
