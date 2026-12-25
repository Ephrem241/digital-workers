import "server-only";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { pageOffset, toPage, type Page } from "@/lib/account";
import { can } from "@/lib/admin-access";
import { activityFromRow, type ActivityEvent, type ActivityRow } from "@/lib/admin-activity";
import {
  adminPersonFromRow,
  adminSettingsFromRow,
  priceChangeFromRow,
  priceRulesFromRow,
  providerStatusFromRow,
  serverCheckFromJson,
  systemStatusFromJson,
  type AdminPerson,
  type AdminPersonRow,
  type AdminSettings,
  type AdminSettingsRow,
  type AlertSettings,
  type PriceChange,
  type PriceHistoryRow,
  type PriceRules,
  type PriceRulesRow,
  type ProviderStatus,
  type ProviderStatusRow,
  type ServerCheck,
  type SettingsCategory,
  type SystemStatus,
} from "@/lib/admin-settings";
import { ROUTES } from "@/lib/constants";
import { isCategoryIconKey } from "@/lib/media";
import { getAdminAccess, requireAdmin } from "@/lib/services/admin";
import { getSupabaseConfig } from "@/lib/supabase/config";

/*
 * Reads for /admin/settings (spec 0016). Like lib/services/admin.ts: the page
 * names the permission, the database checks it again, and nothing is cached
 * between requests. null always means "could not be read", never "empty".
 */

const tab = ROUTES.adminSettingsTab;

export const getAdminSettings = cache(async function getAdminSettings(): Promise<AdminSettings | null> {
  const { supabase } = await requireAdmin(tab("general"), "settings");
  const { data, error } = await supabase.rpc("admin_get_settings");
  const row = (data as AdminSettingsRow[] | null)?.[0];
  return error || !row ? null : adminSettingsFromRow(row);
});

/** For the Pricing tab and the worker form, so it needs `workers`. */
export async function getPriceRules(): Promise<PriceRules | null> {
  const { supabase } = await requireAdmin(ROUTES.adminWorkers, "workers");
  const { data, error } = await supabase.rpc("admin_get_price_rules");
  const row = (data as PriceRulesRow[] | null)?.[0];
  return error || !row ? null : priceRulesFromRow(row);
}

export const PRICE_HISTORY_SIZE = 20;

export async function listPriceHistory(page: number): Promise<Page<PriceChange> | null> {
  const { supabase } = await requireAdmin(tab("pricing"), "settings");
  const { data, error } = await supabase.rpc("admin_list_price_history", {
    p_limit: PRICE_HISTORY_SIZE,
    p_offset: pageOffset(page, PRICE_HISTORY_SIZE),
  });
  return error ? null : toPage(data as PriceHistoryRow[] | null, page, priceChangeFromRow, PRICE_HISTORY_SIZE);
}

export async function listAdmins(returnTab: "admins" | "security" = "admins"): Promise<AdminPerson[] | null> {
  const { supabase } = await requireAdmin(tab(returnTab), "roles");
  const { data, error } = await supabase.rpc("admin_list_admins");
  if (error) return null;
  return ((data ?? []) as AdminPersonRow[]).map(adminPersonFromRow).filter((p) => p !== null);
}

/** What each role may do, straight from the function that enforces it. */
export async function listRolePermissions(): Promise<{ role: string; permissions: string[] }[] | null> {
  const { supabase } = await requireAdmin(tab("admins"), "roles");
  const { data, error } = await supabase.rpc("admin_role_permissions");
  return error ? null : ((data ?? []) as { role: string; permissions: string[] }[]);
}

/** Categories with their subcategories and how many workers use each. */
export async function listSettingsCategories(): Promise<SettingsCategory[] | null> {
  const { supabase } = await requireAdmin(tab("categories"), "workers");
  const [cats, subs, usage] = await Promise.all([
    supabase.from("categories").select("id, slug, name, is_active, icon_key").order("sort_order").order("name"),
    supabase.from("subcategories").select("id, category_id, name, is_active").order("sort_order").order("name"),
    supabase.rpc("admin_category_usage"),
  ]);
  if (cats.error || subs.error || usage.error) return null;
  const rows = (usage.data ?? []) as { category_id: string; subcategory_id: string | null; workers: number | string }[];
  const sum = (match: (r: (typeof rows)[number]) => boolean) =>
    rows.reduce((n, r) => (match(r) ? n + Number(r.workers) : n), 0);
  return (cats.data ?? []).map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    isActive: c.is_active,
    iconKey: isCategoryIconKey(c.id, c.icon_key) ? c.icon_key : null,
    workers: sum((r) => r.category_id === c.id),
    subcategories: (subs.data ?? [])
      .filter((s) => s.category_id === c.id)
      .map((s) => ({ id: s.id, name: s.name, isActive: s.is_active, workers: sum((r) => r.subcategory_id === s.id) })),
  }));
}

/* Payments and system ------------------------------------------------------- */

export async function listProviderStatus(): Promise<ProviderStatus[] | null> {
  const { supabase } = await requireAdmin(tab("payments"), "finance");
  const { data, error } = await supabase.rpc("admin_provider_status");
  return error ? null : ((data ?? []) as ProviderStatusRow[]).map(providerStatusFromRow);
}

const CHECK_TIMEOUT_MS = 6000;

/**
 * What only the Edge Functions know: which providers are installed, which
 * secrets are set (names, never values) and whether R2 answers. Once per
 * request. null when the function does not answer in time.
 */
export const getServerCheck = cache(async function getServerCheck(): Promise<ServerCheck | null> {
  await requireAdmin(tab("payments"), "finance");
  const config = getSupabaseConfig();
  const token = await (await auth()).getToken();
  if (!config || !token) return null;
  try {
    const res = await fetch(`${config.url.replace(/\/+$/, "")}/functions/v1/settings-status`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    return res.ok ? serverCheckFromJson(await res.json()) : null;
  } catch {
    return null;
  }
});

/** Once per request: the pill beside the title and the System tab share it. */
export const getSystemStatus = cache(async function getSystemStatus(): Promise<SystemStatus | null> {
  const { supabase } = await requireAdmin(tab("system"), "settings");
  const { data, error } = await supabase.rpc("admin_system_status");
  return error ? null : systemStatusFromJson(data);
});

/* Alerts ------------------------------------------------------------------------ */

export const ALERTS_SHOWN = 10;
export type Alerts = { items: (ActivityEvent & { isNew: boolean })[]; unread: number };

/** The signed-in admin's own alerts. null when they could not be read, or access is blocked. */
export async function getMyAlerts(): Promise<Alerts | null> {
  // The bell is on every admin page, also where a blocked admin lands: never redirect from here.
  const access = await getAdminAccess();
  if (!access || access.blocked) return null;
  const { supabase } = await requireAdmin(ROUTES.admin, null);
  const { data, error } = await supabase.rpc("admin_list_alerts", { p_limit: ALERTS_SHOWN });
  if (error) return null;
  const rows = (data ?? []) as (ActivityRow & { is_new: boolean })[];
  return {
    items: rows.flatMap((r) => {
      const event = activityFromRow(r);
      return event ? [{ ...event, isNew: r.is_new === true }] : [];
    }),
    unread: Number(rows[0]?.total_count ?? 0),
  };
}

export async function getAlertSettings(): Promise<AlertSettings | null> {
  const { supabase } = await requireAdmin(tab("notifications"), null);
  const { data, error } = await supabase.rpc("admin_get_alert_settings");
  return error ? null : ((data as AlertSettings[] | null)?.[0] ?? null);
}

/** The newest changes to admins and to settings, together. */
export async function listSecurityChanges(): Promise<ActivityEvent[] | null> {
  const { supabase, access } = await requireAdmin(tab("security"), "settings");
  const areas = can(access, "roles") ? ["role", "settings"] : ["settings"];
  const results = await Promise.all(
    areas.map((area) =>
      supabase.rpc("admin_list_activity", { p_area: area, p_from: null, p_to: null, p_limit: 6, p_offset: 0 }),
    ),
  );
  if (results.some((r) => r.error)) return null;
  return results
    .flatMap((r) => ((r.data ?? []) as ActivityRow[]).map(activityFromRow))
    .filter((e) => e !== null)
    .sort((a, b) => b.id - a.id)
    .slice(0, 6);
}
