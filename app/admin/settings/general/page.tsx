import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton, SettingsError } from "@/components/admin/settings/settings-frame";
import { GeneralTab } from "@/components/admin/settings/general-tab";
import { backupsUrl, buildInfo } from "@/lib/build-info";
import { ADMIN_TEXT } from "@/lib/constants";
import { getAdminSettings, getAlertSettings, listProviderStatus } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.settings.tabs.general };

export default function Page() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const [settings, providers, alerts] = await Promise.all([getAdminSettings(), listProviderStatus(), getAlertSettings()]);
  if (!settings) return <SettingsError />;
  return (
    <GeneralTab
      settings={settings}
      providers={providers}
      alerts={alerts}
      build={buildInfo()}
      backupsUrl={backupsUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)}
    />
  );
}
