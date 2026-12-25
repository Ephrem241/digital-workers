import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton } from "@/components/admin/settings/settings-frame";
import { SystemTab } from "@/components/admin/settings/system-tab";
import { systemHealth } from "@/lib/admin-settings";
import { backupsUrl } from "@/lib/build-info";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { listFailedJobs, requireAdmin } from "@/lib/services/admin";
import { getServerCheck, getSystemStatus } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.settings.tabs.system };

export default function Page() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireAdmin(ROUTES.adminSettingsTab("system"), "settings");
  const [system, server, failedJobs] = await Promise.all([getSystemStatus(), getServerCheck(), listFailedJobs()]);
  return (
    <SystemTab
      system={system}
      server={server}
      health={systemHealth(system, server)}
      failedJobs={failedJobs}
      backupsUrl={backupsUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)}
      now={new Date()}
    />
  );
}
