/**
 * The platform settings anyone may see (spec 0016): name, contacts, brand
 * images and maintenance mode. Pure, so it can be unit-tested. Read them with
 * getPublicSettings() in lib/services/public-settings.ts.
 */
import { SITE } from "./constants.ts";
import { isBrandKey } from "./media.ts";

export type PublicSettings = {
  name: string;
  description: string;
  supportEmail: string | null;
  /** E.164, for example +251911234567. */
  supportPhone: string | null;
  /** R2 object keys; null means the built-in image. */
  logoKey: string | null;
  logoDarkKey: string | null;
  faviconKey: string | null;
  maintenanceOn: boolean;
  /** "" when the admin wrote none. */
  maintenanceMessage: string;
};

/** Row returned by `get_public_settings`. */
export type PublicSettingsRow = {
  name: string | null;
  description: string | null;
  support_email: string | null;
  support_phone: string | null;
  logo_key: string | null;
  logo_dark_key: string | null;
  favicon_key: string | null;
  maintenance_on: boolean | null;
  maintenance_message: string | null;
};

/** Used without a database and when the settings cannot be read. */
export const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  name: SITE.name,
  description: SITE.description,
  supportEmail: null,
  supportPhone: null,
  logoKey: null,
  logoDarkKey: null,
  faviconKey: null,
  maintenanceOn: false,
  maintenanceMessage: "",
};

const key = (v: unknown): string | null => (isBrandKey(v) ? v : null);

export function publicSettingsFromRow(row: PublicSettingsRow | null | undefined): PublicSettings {
  if (!row) return DEFAULT_PUBLIC_SETTINGS;
  return {
    name: row.name?.trim() || SITE.name,
    description: row.description?.trim() || SITE.description,
    supportEmail: row.support_email || null,
    supportPhone: row.support_phone || null,
    logoKey: key(row.logo_key),
    logoDarkKey: key(row.logo_dark_key),
    faviconKey: key(row.favicon_key),
    maintenanceOn: row.maintenance_on === true,
    maintenanceMessage: row.maintenance_message?.trim() ?? "",
  };
}

/** The wordmark's two lines: the first word, then the rest ("" for one word). */
export function wordmark(name: string): [string, string] {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  return [first, rest.join(" ")];
}
