import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminOverview } from "@/components/admin/admin-overview";
import { FailedJobs } from "@/components/admin/failed-jobs";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { ADMIN_TEXT } from "@/lib/constants";
import { getAdminStats, listFailedJobs } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.overview.title };

export default function AdminOverviewPage() {
  const t = ADMIN_TEXT.overview;
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-h2">{t.title}</h1>
        <p className="text-muted">{t.text}</p>
      </div>
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={3} /></div>}>
        <OverviewContent />
      </Suspense>
    </>
  );
}

async function OverviewContent() {
  const [stats, failedJobs] = await Promise.all([getAdminStats(), listFailedJobs()]);
  if (!stats) return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  return (
    <>
      <FailedJobs jobs={failedJobs} />
      <AdminOverview stats={stats} />
    </>
  );
}
