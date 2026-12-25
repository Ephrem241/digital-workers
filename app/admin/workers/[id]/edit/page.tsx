import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { BackToWorkers } from "@/components/admin/back-link";
import { WorkerForm } from "@/components/admin/workers/worker-form";
import { WorkerFormHeading, WorkerFormSkeleton } from "@/components/admin/workers/worker-page-bits";
import { formatAccountDate } from "@/lib/account";
import { workerFormValues } from "@/lib/admin";
import { workerCode } from "@/lib/admin-workers";
import { ADMIN_TEXT } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { getAdminWorker, listAdminCategories } from "@/lib/services/admin";
import { getPriceRules } from "@/lib/services/admin-settings";

export const metadata: Metadata = { title: ADMIN_TEXT.form.editTitle };

export default function AdminEditWorkerPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <BackToWorkers />
      <Suspense fallback={<WorkerFormSkeleton />}>
        {params.then(({ id }) => (
          <EditWorkerContent id={id} />
        ))}
      </Suspense>
    </>
  );
}

async function EditWorkerContent({ id }: { id: string }) {
  if (!isWorkerUuid(id)) notFound();
  const [worker, categories, prices] = await Promise.all([getAdminWorker(id), listAdminCategories(), getPriceRules()]);
  if (worker === null) notFound();
  if (worker === "error" || !categories) {
    return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  }
  const values = workerFormValues(worker);
  return (
    <>
      <WorkerFormHeading editing text={ADMIN_TEXT.form.editText(worker.displayName, workerCode(worker.workerNumber))} />
      <WorkerForm
        // New saved values start the form again; a photo change does not, so typing is kept.
        key={JSON.stringify(values)}
        worker={{
          id: worker.id,
          status: worker.verificationStatus,
          consentOn: worker.consentRecordedAt ? formatAccountDate(worker.consentRecordedAt) : null,
          firstPublishedAt: worker.firstPublishedAt,
          photos: worker.photos,
        }}
        values={values}
        categories={categories}
        prices={prices}
      />
    </>
  );
}
