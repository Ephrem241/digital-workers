import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListError } from "@/components/account/list-states";
import { WorkerPreview } from "@/components/admin/workers/worker-preview";
import { WorkerProfileSkeleton } from "@/components/workers/worker-profile";
import { ADMIN_TEXT } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { getAdminWorker } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.preview.title, robots: { index: false } };

/** Admins only (getAdminWorker checks the workers permission). Never cached. */
export default function AdminWorkerPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<WorkerProfileSkeleton />}>
      {params.then(({ id }) => (
        <PreviewContent id={id} />
      ))}
    </Suspense>
  );
}

async function PreviewContent({ id }: { id: string }) {
  if (!isWorkerUuid(id)) notFound();
  const worker = await getAdminWorker(id);
  if (worker === null) notFound();
  if (worker === "error") {
    return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  }
  return <WorkerPreview worker={worker} />;
}
