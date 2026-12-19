import { Eye } from "lucide-react";
import { BackToWorker } from "@/components/admin/back-link";
import { PublishBadge, VerificationBadge } from "@/components/admin/status-badges";
import {
  profileCardClasses,
  WorkerProfileDetails,
  WorkerProfileHeader,
} from "@/components/workers/worker-profile";
import { previewProfileFromDetail, type AdminWorkerDetail } from "@/lib/admin";
import { publishState } from "@/lib/admin-workers";
import { ADMIN_TEXT, PROFILE_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { AdminPhoto, PrivatePhotos } from "./private-photos";

const t = ADMIN_TEXT.preview;

/**
 * The worker's public profile as customers will see it (spec 0012), for
 * admins only: the last saved version, with the main photo (the public copy,
 * or the private original). It never shows a phone number: the contact
 * panel is a note.
 */
export function WorkerPreview({ worker }: { worker: AdminWorkerDetail }) {
  const profile = previewProfileFromDetail(worker);
  const main = worker.photos.find((p) => p.isMain) ?? null;

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <BackToWorker id={worker.id} />

      <section
        aria-labelledby="preview-banner"
        className="flex flex-col gap-3 rounded-card border border-border bg-green-50 p-5 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <Eye aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-green-700" />
          <div className="flex flex-col gap-1">
            <h2 id="preview-banner" className="text-h4 font-bold text-green-700">
              {t.bannerTitle}
            </h2>
            <p className="text-small text-text">{t.bannerText}</p>
          </div>
        </div>
        <p className="flex shrink-0 flex-wrap items-center gap-2 text-small font-semibold text-navy">
          <span className="sr-only">{t.status}:</span>
          <VerificationBadge status={worker.verificationStatus} />
          <PublishBadge state={publishState(worker)} />
        </p>
      </section>

      {/* The same layout as /workers/[id], whose worker name is the page's h1. */}
      <PrivatePhotos photoIds={main ? [main.id] : []}>
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start lg:gap-8">
          <WorkerProfileHeader
            worker={profile}
            photo={
              main ? (
                <AdminPhoto
                  name={worker.displayName}
                  alt={PROFILE_TEXT.photoAlt(worker.displayName, worker.profession, worker.location)}
                  photoKey={worker.photoKey}
                  photoId={main.id}
                  sizes="280px"
                  className="absolute inset-0 size-full text-display"
                />
              ) : undefined
            }
          />
          <aside
            aria-labelledby="preview-contact"
            className={cn(profileCardClasses, "flex flex-col gap-3 p-5 lg:col-start-2 lg:row-span-2 lg:row-start-1")}
          >
            <h2 id="preview-contact" className="text-h4 font-bold">
              {t.contactTitle}
            </h2>
            <p className="flex flex-col">
              <span className="text-small text-muted">{t.price}</span>
              <span className="text-h3 font-bold text-navy">{formatEtb(worker.unlockPriceSantim)}</span>
            </p>
            <p className="text-small text-text">{t.contactText}</p>
          </aside>
          <WorkerProfileDetails worker={profile} />
        </div>
      </PrivatePhotos>
    </div>
  );
}
