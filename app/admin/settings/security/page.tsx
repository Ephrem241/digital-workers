import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton, SettingsError } from "@/components/admin/settings/settings-frame";
import { SecurityTab } from "@/components/admin/settings/security-tab";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";
import { readSignIns, usedSecondFactor } from "@/lib/services/admin-sessions";
import { getAdminSettings, listAdmins, listSecurityChanges } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.settings.tabs.security };

export default function Page() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const { access } = await requireAdmin(ROUTES.adminSettingsTab("security"), "settings");
  const [settings, people, changes, second] = await Promise.all([
    getAdminSettings(),
    listAdmins("security"),
    listSecurityChanges(),
    usedSecondFactor(),
  ]);
  if (!settings) return <SettingsError />;
  return (
    <SecurityTab
      required={settings.requireAdmin2fa}
      usedSecondFactor={second}
      people={people}
      signIns={await readSignIns((people ?? []).map((p) => p.id))}
      changes={changes}
      access={access}
      now={new Date()}
    />
  );
}
