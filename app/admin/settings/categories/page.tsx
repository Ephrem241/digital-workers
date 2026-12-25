import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton, SettingsError } from "@/components/admin/settings/settings-frame";
import { CategoriesTab } from "@/components/admin/settings/categories-tab";
import { ADMIN_TEXT } from "@/lib/constants";
import { listSettingsCategories } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.settings.tabs.categories };

export default function Page() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const categories = await listSettingsCategories();
  return categories ? <CategoriesTab categories={categories} /> : <SettingsError />;
}
