import type { Metadata } from "next";
import { Suspense } from "react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { BackToWorkers } from "@/components/admin/back-link";
import { WorkerForm } from "@/components/admin/worker-form";
import { ADMIN_TEXT } from "@/lib/constants";
import { listAdminCategories } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.workers.newTitle };

export default function AdminNewWorkerPage() {
  const t = ADMIN_TEXT.workers;
  return (
    <>
      <div className="flex flex-col gap-3">
        <BackToWorkers />
        <h1 className="text-h2">{t.newTitle}</h1>
        <p className="max-w-2xl text-muted">{t.newText}</p>
      </div>
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={3} /></div>}>
        <NewWorkerContent />
      </Suspense>
    </>
  );
}

async function NewWorkerContent() {
  const categories = await listAdminCategories();
  if (!categories) return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  return (
    <div className="max-w-3xl">
      <WorkerForm categories={categories} />
    </div>
  );
}
