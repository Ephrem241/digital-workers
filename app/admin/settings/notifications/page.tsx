import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton, SettingsError } from "@/components/admin/settings/settings-frame";
import { NotificationsTab } from "@/components/admin/settings/notifications-tab";
import { visibleAlertGroups } from "@/lib/admin-settings";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";
import { getAlertSettings } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.settings.tabs.notifications };

export default function Page() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const { access } = await requireAdmin(ROUTES.adminSettingsTab("notifications"), null);
  const settings = await getAlertSettings();
  if (!settings) return <SettingsError />;
  return <NotificationsTab settings={settings} groups={visibleAlertGroups(access)} />;
}
