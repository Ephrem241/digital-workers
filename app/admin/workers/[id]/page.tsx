import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { BackToWorkers } from "@/components/admin/back-link";
import { WorkerDetail } from "@/components/admin/workers/worker-detail";
import { WorkerDetailSkeleton } from "@/components/admin/workers/worker-page-bits";
import { ADMIN_TEXT } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { getAdminWorker, listAdminCategories, listWorkerHistory } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.workers.title };

export default function AdminWorkerPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <BackToWorkers />
      <Suspense fallback={<WorkerDetailSkeleton />}>
        {params.then(({ id }) => (
          <WorkerContent id={id} />
        ))}
      </Suspense>
    </>
  );
}

async function WorkerContent({ id }: { id: string }) {
  if (!isWorkerUuid(id)) notFound();
  const [worker, categories, history] = await Promise.all([
    getAdminWorker(id),
    listAdminCategories(),
    listWorkerHistory(id),
  ]);
  if (worker === null) notFound();
  if (worker === "error" || !categories) {
    return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  }
  return (
    <WorkerDetail
      worker={worker}
      history={history}
      categoryActive={categories.find((c) => c.slug === worker.categorySlug)?.isActive ?? false}
    />
  );
}
