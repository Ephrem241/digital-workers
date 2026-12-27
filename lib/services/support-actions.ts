"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import {
  asCategory,
  customerError,
  isTicketId,
  isUuid,
  MESSAGE_MAX,
  readFileIds,
  readText,
  subjectOf,
  SUBJECT_MAX,
  SUBJECT_MIN,
  type NewTicketInput,
  type ReplyInput,
  type SupportFormState,
} from "@/lib/support";
import { createClient } from "@/lib/supabase/server";

/*
 * What a customer may do with their own tickets (spec 0019). None takes a
 * customer id: the database uses the caller's and checks everything again.
 */

const e = SUPPORT_TEXT.customer.errors;
const failed = (message: string, field?: SupportFormState["field"]): SupportFormState => ({ status: "error", message, field });

export async function createMyTicket(input: NewTicketInput): Promise<SupportFormState> {
  const category = asCategory(input?.category);
  if (!category) return failed(e.category, "category");
  const subject = readText(input.subject, SUBJECT_MIN, SUBJECT_MAX);
  if (!subject) return failed(e.subject, "subject");
  const body = readText(input.body, 1, MESSAGE_MAX);
  if (!body) return failed(e.message, "body");
  const files = readFileIds(input.files);
  if (!files || !isUuid(input.key)) return failed(e.invalid);
  const about = subjectOf(category);

  const supabase = await createClient();
  if (!supabase) return failed(e.generic);
  const { data, error } = await supabase.rpc("create_my_ticket", {
    p_category: category,
    p_subject: subject,
    p_body: body,
    p_client_key: input.key,
    // A choice left over from another issue type is not sent.
    p_payment_id: about === "payment" && isUuid(input.recordId) ? input.recordId : null,
    p_worker_id: about === "worker" && isUuid(input.recordId) ? input.recordId : null,
    p_attachment_ids: files,
  });
  if (error) return failed(e[customerError(error.code)]);
  redirect(`${ROUTES.accountTicket(Number(data))}?sent=1`);
}

export async function replyToMyTicket(input: ReplyInput): Promise<SupportFormState> {
  const body = readText(input?.body, 1, MESSAGE_MAX);
  if (!body) return failed(e.message, "body");
  const files = readFileIds(input.files);
  if (!isTicketId(input.ticketId) || !files || !isUuid(input.key)) return failed(e.generic);
  const supabase = await createClient();
  if (!supabase) return failed(e.generic);
  const { error } = await supabase.rpc("reply_to_my_ticket", {
    p_id: input.ticketId,
    p_body: body,
    p_client_key: input.key,
    p_attachment_ids: files,
  });
  if (error) return failed(e[customerError(error.code)]);
  refresh();
  return { status: "success", message: SUPPORT_TEXT.reply.sent };
}

/** `upTo` is the newest message shown, so one that arrives later stays unread. */
export async function markMyTicketRead(id: number, upTo: number): Promise<void> {
  if (!isTicketId(id) || !isTicketId(upTo)) return;
  const supabase = await createClient();
  const { error } = (await supabase?.rpc("mark_my_ticket_read", { p_id: id, p_upto: upTo })) ?? { error: true };
  if (!error) refresh();
}

/** Forget a file that was uploaded but not sent. Also used by admins: it only ever touches the caller's own. */
export async function discardSupportFile(id: string): Promise<void> {
  if (!isUuid(id)) return;
  const supabase = await createClient();
  // Unsent files are deleted after a day anyway, so nothing is lost when this fails.
  await supabase?.rpc("discard_my_support_upload", { p_id: id });
}
