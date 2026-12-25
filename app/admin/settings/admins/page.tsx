import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton, SettingsError } from "@/components/admin/settings/settings-frame";
import { AdminsTab } from "@/components/admin/settings/admins-tab";
import { ADMIN_TEXT } from "@/lib/constants";
import { readTwoFactor } from "@/lib/services/admin-sessions";
import { listAdmins, listRolePermissions } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.settings.tabs.admins };

export default function Page() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const [people, roles] = await Promise.all([listAdmins(), listRolePermissions()]);
  if (!people) return <SettingsError />;
  return <AdminsTab people={people} roles={roles} twoFactor={await readTwoFactor(people.map((p) => p.id))} />;
}
