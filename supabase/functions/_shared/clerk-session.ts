/**
 * Turn a verified Clerk session event into the arguments of
 * `record_admin_session` (spec 0017). Pure, so Node's test runner checks it.
 * The database ignores anyone who is not an admin and repeated deliveries.
 */

export type SessionArgs = {
  p_source_id: string;
  p_event: "created" | "removed" | "ended" | "revoked";
  p_user_id: string;
  p_at: string | null;
  p_ip: string | null;
  p_user_agent: string | null;
};

const EVENTS: Record<string, SessionArgs["p_event"]> = {
  "session.created": "created",
  "session.removed": "removed",
  "session.ended": "ended",
  "session.revoked": "revoked",
};

/** null for every other event. */
export function sessionArgsFromEvent(event: unknown, messageId: string): SessionArgs | null {
  if (!event || typeof event !== "object" || !messageId) return null;
  const e = event as {
    type?: unknown;
    data?: { user_id?: unknown } | null;
    timestamp?: unknown;
    event_attributes?: { http_request?: { client_ip?: unknown; user_agent?: unknown } | null } | null;
  };
  const kind = typeof e.type === "string" && Object.hasOwn(EVENTS, e.type) ? EVENTS[e.type] : undefined;
  const userId = e.data?.user_id;
  if (!kind || typeof userId !== "string" || !/^user_[A-Za-z0-9]+$/.test(userId)) return null;

  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : null);
  const request = e.event_attributes?.http_request;
  const at = typeof e.timestamp === "number" ? new Date(e.timestamp) : null; // milliseconds
  return {
    p_source_id: messageId.slice(0, 200),
    p_event: kind,
    p_user_id: userId,
    p_at: at && !Number.isNaN(at.getTime()) ? at.toISOString() : null,
    p_ip: text(request?.client_ip),
    p_user_agent: text(request?.user_agent),
  };
}
