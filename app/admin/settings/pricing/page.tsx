import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton } from "@/components/admin/settings/settings-frame";
import { PricingTab } from "@/components/admin/settings/pricing-tab";
import { pageFromParam } from "@/lib/account";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";
import { getPriceRules, listPriceHistory } from "@/lib/services/admin-settings";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = { title: ADMIN_TEXT.settings.tabs.pricing };

export default function Page({ searchParams }: Props) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const [sp] = await Promise.all([searchParams, requireAdmin(ROUTES.adminSettingsTab("pricing"), "settings")]);
  const [rules, history] = await Promise.all([getPriceRules(), listPriceHistory(pageFromParam(sp.page))]);
  return <PricingTab rules={rules} history={history} />;
}
