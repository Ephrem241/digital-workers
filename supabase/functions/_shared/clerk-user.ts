/**
 * Turn a verified Clerk webhook event into the arguments of the
 * `sync_clerk_user` Postgres function. Pure, so Node's test runner checks it
 * (clerk-user.test.ts). The database applies the ordering and soft delete
 * rules; this only picks the values (spec 0004, "Value sourcing").
 */

export type SyncArgs = {
  p_event: "created" | "updated" | "deleted";
  p_id: string;
  p_email: string | null;
  p_full_name: string;
  p_updated_at: number | null;
};

type ClerkEmail = { id?: unknown; email_address?: unknown; verification?: { status?: unknown } | null };

const EVENTS: Record<string, SyncArgs["p_event"]> = {
  "user.created": "created",
  "user.updated": "updated",
  "user.deleted": "deleted",
};

/** The primary email address, only when it is verified; trimmed, lowercased, at most 320. */
export function primaryVerifiedEmail(data: Record<string, unknown>): string | null {
  const primaryId = data.primary_email_address_id;
  const list = Array.isArray(data.email_addresses) ? (data.email_addresses as ClerkEmail[]) : [];
  const primary = list.find((e) => e && e.id === primaryId);
  if (!primary || primary.verification?.status !== "verified") return null;
  const email = typeof primary.email_address === "string" ? primary.email_address.trim().toLowerCase() : "";
  return email ? email.slice(0, 320) : null;
}

/** First and last name, trimmed and joined with one space, at most 80 characters. */
export function fullName(data: Record<string, unknown>): string {
  const part = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  return [part(data.first_name), part(data.last_name)].filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 80).trim();
}

/** null for event types we ignore (they still get a 200 so Clerk stops retrying). */
export function syncArgsFromEvent(event: unknown): SyncArgs | null {
  if (!event || typeof event !== "object") return null;
  const { type, data } = event as { type?: unknown; data?: unknown };
  const kind = typeof type === "string" ? EVENTS[type] : undefined;
  if (!kind || !data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (typeof d.id !== "string" || !/^user_[A-Za-z0-9]+$/.test(d.id)) return null;

  if (kind === "deleted") {
    return { p_event: "deleted", p_id: d.id, p_email: null, p_full_name: "", p_updated_at: null };
  }
  const updatedAt = typeof d.updated_at === "number" && Number.isSafeInteger(d.updated_at) ? d.updated_at : null;
  return {
    p_event: kind,
    p_id: d.id,
    p_email: primaryVerifiedEmail(d),
    p_full_name: fullName(d),
    p_updated_at: updatedAt,
  };
}
