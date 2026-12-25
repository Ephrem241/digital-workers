import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { SettingsHeading, StatusPill } from "@/components/admin/settings/settings-frame";
import { SettingsTabs } from "@/components/admin/settings/settings-tabs";
import { can } from "@/lib/admin-access";
import { systemHealth, visibleTabs } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import { getAdminAccess } from "@/lib/services/admin";
import { getServerCheck, getSystemStatus } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.settings.metaTitle };

/**
 * Heading and tabs of Settings (spec 0016). Hiding a tab is only tidiness:
 * each page checks its permission, and the database checks it again.
 */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SettingsHeading
        status={
          <Suspense fallback={null}>
            <Status />
          </Suspense>
        }
      />
      <Suspense fallback={<div aria-hidden="true" className="h-15" />}>
        <Tabs />
      </Suspense>
      {children}
    </>
  );
}

async function Tabs() {
  const access = await getAdminAccess();
  return access && !access.blocked ? <SettingsTabs tabs={visibleTabs(access)} /> : null;
}

async function Status() {
  const access = await getAdminAccess();
  if (!access || !can(access, "settings")) return null;
  const [system, server] = await Promise.all([getSystemStatus(), getServerCheck()]);
  return <StatusPill health={systemHealth(system, server)} />;
}
