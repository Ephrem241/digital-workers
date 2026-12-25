/** What the Settings page says about this build. Written in by next.config.ts and the host. */
export type BuildInfo = { version: string; date: string; environment: string };

export function buildInfo(): BuildInfo {
  const commit = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);
  const version = process.env.APP_VERSION ?? "";
  return {
    version: commit ? `${version} (${commit})` : version,
    date: process.env.APP_BUILD_DATE ?? "",
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
  };
}

/** The project's backup page on Supabase, or null when the address is not a Supabase one (local). */
export function backupsUrl(supabaseUrl: string | undefined): string | null {
  const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(supabaseUrl ?? "")?.[1];
  return ref ? `https://supabase.com/dashboard/project/${ref}/database/backups/scheduled` : null;
}
