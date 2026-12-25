/**
 * Pure helpers for /admin/settings (spec 0016): which tab a role may open,
 * form checks, and turning database rows into what the pages show. No Supabase
 * or Next.js imports, so this file can be unit-tested. Every rule here is
 * checked again in Postgres (migration 0020).
 */
import { normalizePhone, parseEtbToSantim, WORKER_LIMITS, type WorkerErrorCode } from "./admin.ts";
import { ADMIN_ROLES, can, type AdminAccess, type AdminPermission, type AdminRole } from "./admin-access.ts";
import { ROUTES } from "./constants.ts";
import { isE164 } from "./contact-unlock.ts";
import { publicSettingsFromRow, type PublicSettings, type PublicSettingsRow } from "./public-settings.ts";

/* Tabs --------------------------------------------------------------------- */

export const SETTINGS_TABS = [
  "general",
  "admins",
  "categories",
  "pricing",
  "payments",
  "notifications",
  "security",
  "system",
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** What each tab needs. null: every admin role. The database applies the same rule. */
export const TAB_PERMISSION: Record<SettingsTab, AdminPermission | null> = {
  general: "settings",
  admins: "roles",
  categories: "workers",
  pricing: "settings",
  payments: "finance",
  notifications: null,
  security: "settings",
  system: "settings",
};

export function visibleTabs(access: Pick<AdminAccess, "permissions">): SettingsTab[] {
  return SETTINGS_TABS.filter((tab) => {
    const need = TAB_PERMISSION[tab];
    return need === null || can(access, need);
  });
}

/** Where /admin/settings goes: the first tab this role may use. */
export function firstTabHref(access: Pick<AdminAccess, "permissions">): string {
  return ROUTES.adminSettingsTab(visibleTabs(access)[0] ?? "notifications");
}

/* General ------------------------------------------------------------------- */

export const GENERAL_LIMITS = { nameMax: 60, descriptionMax: 200, emailMax: 320, messageMax: 200 } as const;

export type AdminSettings = PublicSettings & {
  requireAdmin2fa: boolean;
  version: number;
  updatedAt: string;
  updatedBy: string | null;
};

export type AdminSettingsRow = PublicSettingsRow & {
  require_admin_2fa: boolean;
  general_version: number;
  updated_at: string;
  updated_by_name: string | null;
};

export function adminSettingsFromRow(row: AdminSettingsRow): AdminSettings {
  return {
    ...publicSettingsFromRow(row),
    requireAdmin2fa: row.require_admin_2fa === true,
    version: Number(row.general_version),
    updatedAt: row.updated_at,
    updatedBy: row.updated_by_name,
  };
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const clean = (v: unknown): string => str(v).replace(/\s+/g, " ").trim();

export type GeneralInput = { name: string; description: string; supportEmail: string; supportPhone: string };
export type FieldErrors<F extends string> = Partial<Record<F, WorkerErrorCode>>;
type Source = { get(name: string): unknown };

export function readGeneralForm(form: Source): {
  value: GeneralInput | null;
  errors: FieldErrors<keyof GeneralInput>;
} {
  const errors: FieldErrors<keyof GeneralInput> = {};
  const name = clean(form.get("name"));
  if (!name) errors.name = "required";
  else if (name.length > GENERAL_LIMITS.nameMax) errors.name = "tooLong";

  const description = clean(form.get("description"));
  if (!description) errors.description = "required";
  else if (description.length > GENERAL_LIMITS.descriptionMax) errors.description = "tooLong";

  const supportEmail = str(form.get("supportEmail")).trim().toLowerCase();
  if (supportEmail.length > GENERAL_LIMITS.emailMax) errors.supportEmail = "tooLong";
  else if (supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) errors.supportEmail = "invalidEmail";

  const rawPhone = str(form.get("supportPhone")).trim();
  const supportPhone = rawPhone ? normalizePhone(rawPhone) : "";
  if (supportPhone && !isE164(supportPhone)) errors.supportPhone = "invalidPhone";

  if (Object.keys(errors).length > 0) return { value: null, errors };
  return { value: { name, description, supportEmail, supportPhone }, errors };
}

/** A version number sent back by a form, or null when it is not one. */
export function readVersion(v: unknown): number | null {
  const s = str(v);
  return /^\d{1,9}$/.test(s) ? Number(s) : null;
}

export const BRAND_SLOTS = ["logo", "logo_dark", "favicon"] as const;
export type BrandSlot = (typeof BRAND_SLOTS)[number];
export function isBrandSlot(v: unknown): v is BrandSlot {
  return (BRAND_SLOTS as readonly unknown[]).includes(v);
}

/* Prices ---------------------------------------------------------------------- */

export type PriceRules = {
  defaultSantim: number | null;
  minSantim: number;
  maxSantim: number;
  version: number;
  /** Workers whose current price is outside the limits. They keep it. */
  outsideCount: number;
};

export type PriceRulesRow = {
  default_santim: number | null;
  min_santim: number;
  max_santim: number;
  version: number;
  outside_count: number | string;
};

export function priceRulesFromRow(row: PriceRulesRow): PriceRules {
  return {
    defaultSantim: row.default_santim,
    minSantim: Number(row.min_santim),
    maxSantim: Number(row.max_santim),
    version: Number(row.version),
    outsideCount: Number(row.outside_count),
  };
}

export type PriceRuleField = "default" | "min" | "max";
export type PriceRuleError = WorkerErrorCode | "minAboveMax" | "defaultOutside";

export function readPriceRules(form: Source): {
  value: { defaultSantim: number | null; minSantim: number; maxSantim: number } | null;
  errors: Partial<Record<PriceRuleField, PriceRuleError>>;
} {
  const errors: Partial<Record<PriceRuleField, PriceRuleError>> = {};
  const read = (field: PriceRuleField): number | null => {
    const raw = str(form.get(field)).trim();
    if (!raw) {
      if (field !== "default") errors[field] = "required";
      return null;
    }
    const santim = parseEtbToSantim(raw);
    if (santim === null) errors[field] = "invalidNumber";
    else if (santim < WORKER_LIMITS.priceMinSantim || santim > WORKER_LIMITS.priceMaxSantim) errors[field] = "priceRange";
    return santim;
  };
  const defaultSantim = read("default");
  const minSantim = read("min");
  const maxSantim = read("max");
  if (minSantim !== null && maxSantim !== null && !errors.min && !errors.max) {
    if (minSantim > maxSantim) errors.min = "minAboveMax";
    else if (defaultSantim !== null && !errors.default && (defaultSantim < minSantim || defaultSantim > maxSantim)) {
      errors.default = "defaultOutside";
    }
  }
  if (Object.keys(errors).length > 0 || minSantim === null || maxSantim === null) return { value: null, errors };
  return { value: { defaultSantim, minSantim, maxSantim }, errors };
}

/** The limits in a DW022 error detail ("5000,20000"), or null. */
export function limitsFromDetail(detail: string | null | undefined): { min: number; max: number } | null {
  const m = /^(\d{1,10}),(\d{1,10})$/.exec(detail ?? "");
  return m ? { min: Number(m[1]), max: Number(m[2]) } : null;
}

export type PriceChange = {
  id: number;
  occurredAt: string;
  actor: string | null;
  /** The worker, or null for a change to the price rules. */
  worker: { id: string; name: string | null } | null;
  isRules: boolean;
  parts: { field: "price" | PriceRuleField; from: number | null; to: number | null }[];
};

export type PriceHistoryRow = {
  id: number | string;
  occurred_at: string;
  kind: string;
  actor_id: string | null;
  actor_name: string | null;
  worker_id: string | null;
  worker_name: string | null;
  details: Record<string, unknown> | null;
  total_count: number | string;
};

const santim = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null);

export function priceChangeFromRow(row: PriceHistoryRow): PriceChange {
  const d = row.details ?? {};
  const isRules = row.kind === "price_rules_changed";
  const part = (field: PriceChange["parts"][number]["field"], from: unknown, to: unknown) => ({
    field,
    from: santim(from),
    to: santim(to),
  });
  const parts = isRules
    ? [
        part("default", d.old_default, d.default),
        part("min", d.old_min, d.min),
        part("max", d.old_max, d.max),
      ].filter((p) => p.from !== p.to)
    : [part("price", d.old_price_santim, d.price_santim)];
  return {
    id: Number(row.id),
    occurredAt: row.occurred_at,
    actor: row.actor_id ? (row.actor_name ?? "") : null,
    worker: row.worker_id ? { id: row.worker_id, name: row.worker_name } : null,
    isRules,
    parts,
  };
}

/* Admins ------------------------------------------------------------------------ */

export type AdminPerson = {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  isActive: boolean;
  turnedOffAt: string | null;
  createdAt: string;
  isMe: boolean;
};

export type AdminPersonRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  is_active: boolean;
  turned_off_at: string | null;
  created_at: string;
  is_me: boolean;
};

export function isAdminRole(v: unknown): v is AdminRole {
  return (ADMIN_ROLES as readonly unknown[]).includes(v);
}

export function adminPersonFromRow(row: AdminPersonRow): AdminPerson | null {
  if (!isAdminRole(row.role)) return null;
  return {
    id: row.id,
    name: row.full_name?.trim() ?? "",
    email: row.email ?? "",
    role: row.role,
    isActive: row.is_active === true,
    turnedOffAt: row.turned_off_at,
    createdAt: row.created_at,
    isMe: row.is_me === true,
  };
}

/** A Clerk user id. Anything else is refused before it reaches Clerk or Postgres. */
export function isUserId(v: unknown): v is string {
  return typeof v === "string" && /^user_[A-Za-z0-9]{1,60}$/.test(v);
}

/** What Clerk says about one admin's sign in. null fields: Clerk could not be asked. */
export type SignInState = {
  twoFactor: boolean | null;
  sessions: { id: string; lastActiveAt: number; device: string; place: string }[] | null;
};

/* Categories ---------------------------------------------------------------------- */

export type SettingsSubcategory = { id: string; name: string; isActive: boolean; workers: number };
export type SettingsCategory = {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
  iconKey: string | null;
  workers: number;
  subcategories: SettingsSubcategory[];
};

/** Move one id up or down. The same list when it is already at that end. */
export function moveId(ids: readonly string[], id: string, by: -1 | 1): string[] {
  const from = ids.indexOf(id);
  const to = from + by;
  const next = [...ids];
  if (from < 0 || to < 0 || to >= ids.length) return next;
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/* Payment providers ------------------------------------------------------------------ */

export type ProviderMode = "test" | "live";
export type ProviderStatus = {
  code: string;
  name: string;
  description: string;
  mode: ProviderMode;
  isEnabled: boolean;
  readyAt: string | null;
  lastEventAt: string | null;
  errors7d: number;
  openPayments: number;
};

export type ProviderStatusRow = {
  code: string;
  name: string;
  description: string | null;
  mode: string;
  is_enabled: boolean;
  ready_at: string | null;
  last_event_at: string | null;
  errors_7d: number | string;
  open_payments: number | string;
};

export function providerStatusFromRow(row: ProviderStatusRow): ProviderStatus {
  return {
    code: row.code,
    name: row.name,
    description: row.description ?? "",
    mode: row.mode === "live" ? "live" : "test",
    isEnabled: row.is_enabled === true,
    readyAt: row.ready_at,
    lastEventAt: row.last_event_at,
    errors7d: Number(row.errors_7d),
    openPayments: Number(row.open_payments),
  };
}

/* What the settings-status Edge Function reports. Names and yes or no, never a value. */

export type ServerCheck = {
  providers: { code: string; integrated: boolean; webhookUrl: string; secrets: { name: string; set: boolean }[] }[];
  /** null when the caller may not see it. */
  storage: { ok: boolean; publicBucket: boolean; privateBucket: boolean; mediaUrl: boolean; purge: boolean } | null;
};

const obj = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export function serverCheckFromJson(json: unknown): ServerCheck | null {
  const root = obj(json);
  if (!root || !Array.isArray(root.providers)) return null;
  const providers = root.providers.flatMap((p) => {
    const o = obj(p);
    if (!o || typeof o.code !== "string") return [];
    const secrets = (Array.isArray(o.secrets) ? o.secrets : []).flatMap((s) => {
      const x = obj(s);
      // Only the name and yes or no are kept, whatever else was sent.
      return x && typeof x.name === "string" ? [{ name: x.name, set: x.set === true }] : [];
    });
    return [{ code: o.code, integrated: o.integrated === true, webhookUrl: str(o.webhookUrl), secrets }];
  });
  const s = obj(root.storage);
  return {
    providers,
    storage: s && {
      ok: s.publicBucket === true && s.privateBucket === true && s.mediaUrl === true,
      publicBucket: s.publicBucket === true,
      privateBucket: s.privateBucket === true,
      mediaUrl: s.mediaUrl === true,
      purge: s.purge === true,
    },
  };
}

/* System -------------------------------------------------------------------------------- */

export type SystemStatus = {
  checkedAt: string;
  database: { sizeBytes: number; version: string };
  jobs: { pending: number; running: number; failed: number; oldestDueAt: string | null };
  /** null when the database does not let us read them. */
  schedules: { name: string; active: boolean; lastRunAt: string | null; lastStatus: string | null }[] | null;
};

export function systemStatusFromJson(json: unknown): SystemStatus | null {
  const o = obj(json);
  const db = obj(o?.database);
  const jobs = obj(o?.jobs);
  if (!o || !db || !jobs || typeof o.checked_at !== "string") return null;
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const date = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    checkedAt: o.checked_at,
    database: { sizeBytes: n(db.size_bytes), version: str(db.version) },
    jobs: { pending: n(jobs.pending), running: n(jobs.running), failed: n(jobs.failed), oldestDueAt: date(jobs.oldest_due_at) },
    schedules: Array.isArray(o.schedules)
      ? o.schedules.flatMap((s) => {
          const x = obj(s);
          return x && typeof x.name === "string"
            ? [{ name: x.name, active: x.active === true, lastRunAt: date(x.last_run_at), lastStatus: date(x.last_status) }]
            : [];
        })
      : null,
  };
}

/** "unknown" means the check itself failed. It is never shown as working. */
export type Health = "ok" | "problem" | "unknown";
/** A due job normally runs within a minute. */
export const JOBS_LATE_MS = 15 * 60_000;

export type SystemHealth = { database: Health; jobs: Health; functions: Health; storage: Health };

export function systemHealth(system: SystemStatus | null, server: ServerCheck | null): SystemHealth {
  let jobs: Health = "unknown";
  if (system) {
    const late =
      system.jobs.oldestDueAt !== null &&
      Date.parse(system.checkedAt) - Date.parse(system.jobs.oldestDueAt) > JOBS_LATE_MS;
    const badSchedule = system.schedules?.some((s) => !s.active || s.lastStatus === "failed") ?? false;
    if (system.jobs.failed > 0 || late || badSchedule) jobs = "problem";
    // Without the schedules we cannot say that jobs run at all.
    else jobs = system.schedules === null || system.schedules.length === 0 ? "unknown" : "ok";
  }
  return {
    database: system ? "ok" : "unknown",
    jobs,
    functions: server ? "ok" : "unknown",
    storage: server?.storage ? (server.storage.ok ? "ok" : "problem") : "unknown",
  };
}

/** For the pill beside the title. */
export function healthSummary(h: SystemHealth): { state: Health; count: number } {
  const all = Object.values(h);
  const problems = all.filter((x) => x === "problem").length;
  if (problems > 0) return { state: "problem", count: problems };
  const unknown = all.filter((x) => x === "unknown").length;
  return unknown > 0 ? { state: "unknown", count: unknown } : { state: "ok", count: 0 };
}

/** 53477376 -> "51 MB". */
export function formatBytes(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.max(1, Math.round(mb)).toLocaleString("en-US")} MB`;
}

/* Alerts ----------------------------------------------------------------------------------- */

export const ALERT_GROUPS = ["purchases", "payments", "verification", "system"] as const;
export type AlertGroup = (typeof ALERT_GROUPS)[number];
export type AlertSettings = Record<AlertGroup, boolean>;

/** The alert groups this role can receive at all, as in private.my_alert_groups(). */
export function visibleAlertGroups(access: Pick<AdminAccess, "permissions">): AlertGroup[] {
  const seen: Record<AlertGroup, boolean> = {
    purchases: can(access, "customers") || can(access, "finance"),
    payments: can(access, "finance"),
    verification: can(access, "workers"),
    system: can(access, "settings"),
  };
  return ALERT_GROUPS.filter((g) => seen[g]);
}
