import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { BackToWorkers } from "@/components/admin/back-link";
import { DeleteWorkerForm } from "@/components/admin/delete-worker-form";
import { ListingBadge, VerificationBadge } from "@/components/admin/status-badges";
import { WorkerForm } from "@/components/admin/worker-form";
import { WorkerPhotoForm } from "@/components/admin/worker-photo-form";
import { FormAlert } from "@/components/forms/form-alert";
import { formatAccountDate } from "@/lib/account";
import { workerFormValues } from "@/lib/admin";
import { ADMIN_TEXT } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { getAdminWorker, listAdminCategories } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.workers.editTitle };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function AdminEditWorkerPage({ params, searchParams }: Props) {
  return (
    <>
      <BackToWorkers />
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={3} /></div>}>
        {Promise.all([params, searchParams]).then(([{ id }, sp]) => (
          <EditWorkerContent id={id} created={sp.created === "1"} />
        ))}
      </Suspense>
    </>
  );
}

async function EditWorkerContent({ id, created }: { id: string; created: boolean }) {
  if (!isWorkerUuid(id)) notFound();

  const [worker, categories] = await Promise.all([getAdminWorker(id), listAdminCategories()]);
  if (worker === null) notFound();
  if (worker === "error" || !categories) {
    return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-h2 break-words">{worker.displayName}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <VerificationBadge status={worker.verificationStatus} />
          <ListingBadge listed={worker.isListed} />
          {worker.purchaseCount > 0 && (
            <span className="text-small text-muted">{ADMIN_TEXT.workers.purchases(worker.purchaseCount)}</span>
          )}
        </div>
      </div>
      {created && <FormAlert tone="success" title={ADMIN_TEXT.workers.created} />}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <WorkerForm
          key={worker.updatedAt}
          workerId={worker.id}
          values={workerFormValues(worker)}
          categories={categories}
          consentRecordedOn={worker.consentRecordedAt ? formatAccountDate(worker.consentRecordedAt) : undefined}
        />
        <div className="flex flex-col gap-6">
          <WorkerPhotoForm
            workerId={worker.id}
            workerName={worker.displayName}
            photoKey={worker.photoKey}
            isListed={worker.isListed}
          />
          <DeleteWorkerForm workerId={worker.id} purchaseCount={worker.purchaseCount} />
        </div>
      </div>
    </div>
  );
}
