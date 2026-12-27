"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { adminErrorKind, type AdminFormState } from "@/lib/admin";
import { isCustomerId } from "@/lib/admin-customers";
import { ADMIN_TEXT, ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import {
  asCategory,
  asPriority,
  asStatus,
  isTicketId,
  isUuid,
  MESSAGE_MAX,
  NOTE_MAX,
  readFileIds,
  readText,
  SUBJECT_MAX,
  SUBJECT_MIN,
  type NewAdminTicketInput,
  type ReplyInput,
  type SupportFormState,
} from "@/lib/support";
import { requireAdmin } from "@/lib/services/admin";
import { requireSupport } from "@/lib/services/admin-support";

/*
 * Every change an admin can make to a ticket (spec 0019). The database checks
 * the role for this ticket's category again and writes the audit log. No
 * action here changes a payment: refunds stay on the transaction page.
 */

const E = ADMIN_TEXT.errors;
const T = SUPPORT_TEXT.admin;
const failed = (message: string): AdminFormState => ({ status: "error", message });

function result(error: { code?: string } | null, message?: string): AdminFormState {
  if (error) return failed(E[adminErrorKind(error.code)]);
  refresh();
  return { status: "success", message };
}

export async function replyToTicket(input: ReplyInput): Promise<SupportFormState> {
  const body = readText(input?.body, 1, MESSAGE_MAX);
  if (!body) return { status: "error", message: SUPPORT_TEXT.customer.errors.message, field: "body" };
  const files = readFileIds(input.files);
  if (!isTicketId(input.ticketId) || !files || !isUuid(input.key)) return failed(E.invalid) as SupportFormState;
  const { supabase } = await requireSupport();
  const { error } = await supabase.rpc("admin_reply_to_ticket", {
    p_id: input.ticketId,
    p_body: body,
    p_client_key: input.key,
    p_attachment_ids: files,
  });
  if (error) return { status: "error", message: E[adminErrorKind(error.code)] };
  refresh();
  return { status: "success", message: SUPPORT_TEXT.reply.sent };
}

export async function addTicketNote(id: number, note: string): Promise<AdminFormState> {
  const body = readText(note, 1, NOTE_MAX);
  if (!isTicketId(id) || !body) return failed(T.notes.empty);
  const { supabase } = await requireSupport();
  const { error } = await supabase.rpc("admin_add_ticket_note", { p_id: id, p_body: body });
  return result(error, T.notes.saved);
}

/** null: nobody. */
export async function assignTicket(id: number, adminId: string | null): Promise<AdminFormState> {
  if (!isTicketId(id) || (adminId !== null && typeof adminId !== "string")) return failed(E.invalid);
  const { supabase } = await requireSupport();
  const { error } = await supabase.rpc("admin_assign_ticket", { p_id: id, p_admin_id: adminId });
  return result(error, adminId ? T.actions.assigned : T.actions.unassigned);
}

export async function setTicketPriority(id: number, value: string): Promise<AdminFormState> {
  const priority = asPriority(value);
  if (!isTicketId(id) || !priority) return failed(E.invalid);
  const { supabase } = await requireSupport();
  const { error } = await supabase.rpc("admin_set_ticket_priority", { p_id: id, p_priority: priority });
  return result(error, T.detail.saved);
}

/** Needs `customers`: it decides whether finance admins see the ticket. */
export async function setTicketCategory(id: number, value: string): Promise<AdminFormState> {
  const category = asCategory(value);
  if (!isTicketId(id) || !category) return failed(E.invalid);
  const { supabase } = await requireAdmin(ROUTES.adminSupport, "customers");
  const { error } = await supabase.rpc("admin_set_ticket_category", { p_id: id, p_category: category });
  return result(error, T.detail.saved);
}

export async function setTicketStatus(id: number, value: string): Promise<AdminFormState> {
  const status = asStatus(value);
  if (!isTicketId(id) || !status) return failed(E.invalid);
  const { supabase } = await requireSupport();
  const { error } = await supabase.rpc("admin_set_ticket_status", { p_id: id, p_status: status });
  return result(error, T.actions.moved[status]);
}

/** Links a payment to look into, or null for none. Changes nothing about the payment. */
export async function linkTicketPayment(id: number, paymentId: string | null): Promise<AdminFormState> {
  if (!isTicketId(id) || (paymentId !== null && !isUuid(paymentId))) return failed(E.invalid);
  const { supabase } = await requireAdmin(ROUTES.adminSupport, "finance");
  const { error } = await supabase.rpc("admin_link_ticket_payment", { p_id: id, p_payment_id: paymentId });
  return result(error, paymentId ? T.payment.linked : T.payment.unlinked);
}

/** `upTo` is the newest message shown, so one that arrives later stays unread. */
export async function markTicketRead(id: number, upTo: number): Promise<void> {
  if (!isTicketId(id) || !isTicketId(upTo)) return;
  const { supabase } = await requireSupport();
  const { error } = await supabase.rpc("admin_mark_ticket_read", { p_id: id, p_upto: upTo });
  if (!error) refresh();
}

export async function createTicketFor(input: NewAdminTicketInput): Promise<SupportFormState> {
  const e = SUPPORT_TEXT.customer.errors;
  const category = asCategory(input?.category);
  if (!category) return { status: "error", message: e.category, field: "category" };
  const subject = readText(input.subject, SUBJECT_MIN, SUBJECT_MAX);
  if (!subject) return { status: "error", message: e.subject, field: "subject" };
  const body = readText(input.body, 1, MESSAGE_MAX);
  if (!body) return { status: "error", message: e.message, field: "body" };
  const files = readFileIds(input.files);
  if (!files || !isUuid(input.key) || !isCustomerId(input.customerId)) return { status: "error", message: E.invalid };

  const { supabase } = await requireAdmin(ROUTES.adminNewTicket, "customers");
  const { data, error } = await supabase.rpc("admin_create_ticket", {
    p_customer_id: input.customerId,
    p_category: category,
    p_subject: subject,
    p_body: body,
    p_client_key: input.key,
    p_priority: asPriority(input.priority),
    p_attachment_ids: files,
  });
  if (error) return { status: "error", message: E[adminErrorKind(error.code)] };
  redirect(ROUTES.adminTicket(Number(data)));
}
