import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton, SettingsError } from "@/components/admin/settings/settings-frame";
import { PaymentsTab } from "@/components/admin/settings/payments-tab";
import { can } from "@/lib/admin-access";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";
import { getServerCheck, listProviderStatus } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.settings.tabs.payments };

export default function Page() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Content />
    </Suspense>
  );
}

/** A finance admin may look; only a Super Admin may change anything. */
async function Content() {
  const { access } = await requireAdmin(ROUTES.adminSettingsTab("payments"), "finance");
  const [providers, check] = await Promise.all([listProviderStatus(), getServerCheck()]);
  if (!providers) return <SettingsError />;
  return <PaymentsTab providers={providers} check={check} canEdit={can(access, "settings")} />;
}
