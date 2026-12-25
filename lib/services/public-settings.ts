import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/constants";
import {
  DEFAULT_PUBLIC_SETTINGS,
  publicSettingsFromRow,
  type PublicSettings,
  type PublicSettingsRow,
} from "@/lib/public-settings";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createPublicClient } from "@/lib/supabase/public";

/*
 * The platform name, contacts, brand images and maintenance banner (spec
 * 0016). Up to 5 minutes stale; 0 s after an admin edit, which expires
 * CACHE_TAGS.settings. A late banner is harmless: the database itself refuses
 * a new payment in maintenance mode, and reads that live.
 */
async function publicSettingsCached(): Promise<PublicSettings> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 86400 });
  cacheTag(CACHE_TAGS.settings);

  const supabase = createPublicClient();
  if (!supabase) return DEFAULT_PUBLIC_SETTINGS;
  const { data, error } = await supabase.rpc("get_public_settings");
  if (error) {
    // Returned, not thrown: every page's logo reads this, and an error thrown
    // in a cached function fails the whole build even when it is caught.
    // The built-in values are then kept for a minute at most.
    console.error(`Public settings read failed (${error.code ?? "unknown"})`);
    cacheLife({ stale: 300, revalidate: 60, expire: 300 });
    return DEFAULT_PUBLIC_SETTINGS;
  }
  return publicSettingsFromRow((data as PublicSettingsRow[] | null)?.[0]);
}

/** Never fails: without an answer the site keeps its built-in name and logo. */
export async function getPublicSettings(): Promise<PublicSettings> {
  if (!getSupabaseConfig()) return DEFAULT_PUBLIC_SETTINGS;
  try {
    return await publicSettingsCached();
  } catch (error) {
    console.error("Public settings unavailable:", error);
    return DEFAULT_PUBLIC_SETTINGS;
  }
}
