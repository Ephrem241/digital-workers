import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SettingsSkeleton } from "@/components/admin/settings/settings-frame";
import { firstTabHref } from "@/lib/admin-settings";
import { ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";

/** Opens the first tab this role may use. */
export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <GoToFirstTab />
    </Suspense>
  );
}

async function GoToFirstTab() {
  const { access } = await requireAdmin(ROUTES.adminSettings, null);
  redirect(firstTabHref(access));
  return null;
}
