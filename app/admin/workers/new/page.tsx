import type { Metadata } from "next";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { BackToWorkers } from "@/components/admin/back-link";
import { AddWorkerForm } from "@/components/admin/workers/worker-form";
import { WorkerFormHeading, WorkerFormSkeleton } from "@/components/admin/workers/worker-page-bits";
import { ADMIN_TEXT } from "@/lib/constants";
import { listAdminCategories } from "@/lib/services/admin";
import { getPriceRules } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.form.newTitle };

export default function AdminNewWorkerPage() {
  return (
    <>
      <BackToWorkers />
      <WorkerFormHeading />
      <Suspense fallback={<WorkerFormSkeleton />}>
        <NewWorkerContent />
      </Suspense>
    </>
  );
}

async function NewWorkerContent() {
  const [categories, prices] = await Promise.all([listAdminCategories(), getPriceRules()]);
  if (!categories) return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  return <AddWorkerForm categories={categories} prices={prices} />;
}
