/**
 * Pure helpers for the contact-unlock flow: turning the database's answers
 * into page states, and formatting phone numbers. No Supabase or Next.js
 * imports, so this file can be unit-tested directly.
 *
 * The rules themselves (who may see a number, the price, rate limits) live in
 * Postgres: see supabase/migrations/0002_workers_and_contact_unlocking.sql.
 */

/** What the contact panel on a worker profile shows. Decided on the server. */
export type ContactAccess =
  /** Supabase is not configured: accounts and unlocking are unavailable. */
  | { kind: "unconfigured" }
  /** Not signed in: "Unlock Contact" goes to log in, then back here. */
  | { kind: "signed-out" }
  /** Signed in, not bought: "Unlock Contact" starts the unlock. */
  | { kind: "locked" }
  /** Bought (or admin): the phone number, read live from the database. */
  | { kind: "unlocked"; phoneE164: string }
  /** Bought, but the number has been removed by an admin. */
  | { kind: "missing" }
  /** Too many contact reads from this account. */
  | { kind: "rate-limited" }
  /** The database could not be reached or answered unexpectedly. */
  | { kind: "error" };

/** Outcome of selecting "Unlock Contact", shown in the panel. */
export type UnlockResult =
  | "idle"
  | "payments-unavailable"
  | "already-unlocked"
  | "not-available"
  | "rate-limited"
  /** An admin has disabled this account: no new unlocks. */
  | "account-disabled"
  | "demo"
  | "error";

export type UnlockFormState = { result: UnlockResult };

export const initialUnlockState: UnlockFormState = { result: "idle" };

/** Row returned by the `get_worker_contact` RPC. */
export type WorkerContactRow = { status: string; phone_e164: string | null };

/** Row returned by the `start_contact_unlock` RPC. */
export type StartUnlockRow = { status: string; price_santim: number | null };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Real workers have UUID ids; demo records do not, and never reach the database. */
export function isWorkerUuid(id: string): boolean {
  return UUID_PATTERN.test(id);
}

/** Map a `get_worker_contact` row to a panel state. Unknown answers become "error". */
export function contactAccessFromRow(row: WorkerContactRow | null | undefined): ContactAccess {
  switch (row?.status) {
    case "unlocked":
      return row.phone_e164 && isE164(row.phone_e164)
        ? { kind: "unlocked", phoneE164: row.phone_e164 }
        : { kind: "error" };
    case "locked":
      return { kind: "locked" };
    case "missing":
      return { kind: "missing" };
    case "rate_limited":
      return { kind: "rate-limited" };
    default:
      return { kind: "error" };
  }
}

/**
 * Map a `start_contact_unlock` row to a result. Nothing here can produce a
 * successful purchase: access only ever comes from the database after a
 * verified payment.
 */
export function unlockResultFromRow(row: StartUnlockRow | null | undefined): UnlockResult {
  switch (row?.status) {
    case "payments_unavailable":
      return "payments-unavailable";
    case "already_unlocked":
      return "already-unlocked";
    case "not_available":
      return "not-available";
    case "rate_limited":
      return "rate-limited";
    case "account_disabled":
      return "account-disabled";
    default:
      return "error";
  }
}

const E164_PATTERN = /^\+[1-9][0-9]{7,14}$/;

export function isE164(phone: string): boolean {
  return E164_PATTERN.test(phone);
}

/**
 * Format an E.164 number for reading. Ethiopian numbers (+251 and nine
 * digits) are grouped as "+251 91 123 4567"; others are left as stored.
 */
export function formatPhone(e164: string): string {
  const et = /^\+251(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return et ? `+251 ${et[1]} ${et[2]} ${et[3]}` : e164;
}

/** `tel:` link for an E.164 number, or null if it is not one. */
export function telHref(e164: string): string | null {
  return isE164(e164) ? `tel:${e164}` : null;
}
