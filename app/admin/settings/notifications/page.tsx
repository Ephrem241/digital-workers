import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton, SettingsError } from "@/components/admin/settings/settings-frame";
import { NotificationsTab } from "@/components/admin/settings/notifications-tab";
import { visibleCategories } from "@/lib/admin-notifications";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";
import { getNotificationPreferences } from "@/lib/services/admin-notifications";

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
  const settings = await getNotificationPreferences();
  if (!settings) return <SettingsError />;
  return <NotificationsTab settings={settings} categories={visibleCategories(access)} />;
}
