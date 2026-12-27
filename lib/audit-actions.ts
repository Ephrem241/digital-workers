/**
 * Admin actions whose refusals go in the audit log (spec 0017). A refused
 * change rolls back in the database, its own log row included, so the server
 * reports it afterwards with `admin_record_failure`. Pure, no imports.
 *
 * Mirrors `private.audit_action_area` in Postgres; audit-actions.test.ts
 * compares the two. A new admin write must be added to both.
 */

export type AuditSubject = "worker" | "profile" | "payment";
export type AuditActionArea = "worker" | "category" | "customer" | "finance" | "role" | "settings" | "system" | "security" | "support";
type Action = { area: AuditActionArea; /** The argument that holds the id of what it was about. */ subject?: [argument: string, type: AuditSubject] };

export const AUDIT_ACTIONS = {
  admin_save_worker: { area: "worker", subject: ["p_id", "worker"] },
  admin_review_worker: { area: "worker", subject: ["p_id", "worker"] },
  admin_update_workers: { area: "worker" },
  admin_delete_worker: { area: "worker", subject: ["p_id", "worker"] },
  admin_add_worker_photo: { area: "worker", subject: ["p_worker_id", "worker"] },
  admin_set_main_photo: { area: "worker", subject: ["p_worker_id", "worker"] },
  admin_remove_worker_photo: { area: "worker", subject: ["p_worker_id", "worker"] },
  admin_reorder_categories: { area: "category" },
  admin_reorder_subcategories: { area: "category" },
  /** Written directly as tables, under RLS. */
  categories: { area: "category" },
  subcategories: { area: "category" },
  admin_set_customer_disabled: { area: "customer", subject: ["p_id", "profile"] },
  admin_update_customer: { area: "customer", subject: ["p_id", "profile"] },
  admin_add_customer_note: { area: "customer", subject: ["p_id", "profile"] },
  admin_delete_customer_note: { area: "customer" },
  admin_send_customer_message: { area: "customer", subject: ["p_id", "profile"] },
  admin_export_customers: { area: "customer" },
  admin_record_refund: { area: "finance", subject: ["p_payment_id", "payment"] },
  admin_resolve_payment_issue: { area: "finance", subject: ["p_id", "payment"] },
  admin_request_payment_check: { area: "finance", subject: ["p_id", "payment"] },
  admin_export_payments: { area: "finance" },
  admin_export_report: { area: "finance" },
  admin_set_payment_provider: { area: "finance" },
  admin_grant_role: { area: "role" },
  admin_update_admin: { area: "role", subject: ["p_id", "profile"] },
  admin_remove_admin: { area: "role", subject: ["p_id", "profile"] },
  admin_set_admin_active: { area: "role", subject: ["p_id", "profile"] },
  admin_record_sign_out: { area: "role", subject: ["p_id", "profile"] },
  admin_save_general: { area: "settings" },
  admin_set_maintenance: { area: "settings" },
  admin_set_brand_image: { area: "settings" },
  admin_save_price_rules: { area: "settings" },
  admin_set_require_2fa: { area: "settings" },
  admin_save_notification_preferences: { area: "settings" },
  admin_retry_job: { area: "system" },
  admin_create_ticket: { area: "support", subject: ["p_customer_id", "profile"] },
  admin_reply_to_ticket: { area: "support" },
  admin_add_ticket_note: { area: "support" },
  admin_assign_ticket: { area: "support" },
  admin_set_ticket_priority: { area: "support" },
  admin_set_ticket_category: { area: "support" },
  admin_set_ticket_status: { area: "support" },
  admin_link_ticket_payment: { area: "support" },
  /** Not a database call: a page the admin's role may not open. */
  open_page: { area: "security" },
  admin_export_audit_events: { area: "security" },
} as const satisfies Record<string, Action>;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

/** Arguments of `admin_record_failure`. */
export type FailureArgs = {
  p_action: AuditAction;
  p_code: string;
  p_worker_id: string | null;
  p_profile_id: string | null;
  p_payment_id: string | null;
};

export function failureArgs(action: AuditAction, code: string, id?: { type: AuditSubject; value: string }): FailureArgs {
  return {
    p_action: action,
    p_code: code,
    p_worker_id: id?.type === "worker" ? id.value : null,
    p_profile_id: id?.type === "profile" ? id.value : null,
    p_payment_id: id?.type === "payment" ? id.value : null,
  };
}

/** The audited action behind a request to the database API, or null for a read or anything else. */
export function auditedAction(url: string, method: string): AuditAction | null {
  if (method === "GET" || method === "HEAD") return null;
  const path = /\/rest\/v1\/(?:rpc\/)?([a-z0-9_]+)$/.exec(new URL(url).pathname);
  const name = path?.[1] ?? "";
  return Object.hasOwn(AUDIT_ACTIONS, name) ? (name as AuditAction) : null;
}

// The database refuses the whole report when an id has the wrong shape.
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ID: Record<AuditSubject, RegExp> = { worker: UUID, payment: UUID, profile: /^user_[A-Za-z0-9]{1,60}$/ };

/**
 * What to report about a refused request. Only the error code and an id leave
 * here: never the database's message or the other arguments, which can hold
 * names, notes and phone numbers.
 */
export function failureFrom(action: AuditAction, requestBody: unknown, responseBody: string): FailureArgs {
  const parse = (v: unknown): Record<string, unknown> => {
    try {
      const o: unknown = typeof v === "string" ? JSON.parse(v) : null;
      return o && typeof o === "object" ? (o as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };
  const code = parse(responseBody).code;
  const { subject }: Action = AUDIT_ACTIONS[action];
  const id = subject && parse(requestBody)[subject[0]];
  return failureArgs(
    action,
    typeof code === "string" && /^[A-Za-z0-9_]{1,20}$/.test(code) ? code : "unknown",
    subject && typeof id === "string" && ID[subject[1]].test(id) ? { type: subject[1], value: id } : undefined,
  );
}
