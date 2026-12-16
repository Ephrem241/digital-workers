import Image from "next/image";
import { BadgeCheck, MapPin } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import type { SavedWorker } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { initials } from "@/lib/worker-profile";
import { SaveWorkerButton } from "./save-worker-button";

/**
 * A saved worker: photo, filled heart (removes it), name, profession,
 * location and View Profile. No ratings: there is no rating data (spec 0005).
 */
export function FavoriteCard({ worker: w }: { worker: SavedWorker }) {
  const t = ACCOUNT_TEXT.favorites;
  return (
    <article className="flex h-full flex-col gap-3 rounded-card bg-surface p-2.5 shadow-card ring-1 ring-border/60">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-green-50">
        {w.photo ? (
          <Image
            src={w.photo}
            alt=""
            fill
            sizes="(min-width: 1280px) 180px, (min-width: 640px) 33vw, 100vw"
            className="object-cover"
          />
        ) : (
          <span aria-hidden="true" className="flex size-full items-center justify-center text-h3 font-bold text-green-700">
            {initials(w.displayName)}
          </span>
        )}
        <SaveWorkerButton workerId={w.workerId} name={w.displayName} saved className="absolute top-2 right-2" />
      </div>
      <div className="flex flex-1 flex-col gap-0.5 px-1.5">
        <h3 className="flex items-center gap-1.5 font-bold break-words text-navy">
          {w.displayName}
          {w.verified && (
            <BadgeCheck role="img" aria-hidden="false" aria-label={ACCOUNT_TEXT.contactActions.verified} className="size-4 shrink-0 text-green" />
          )}
        </h3>
        <p className="text-small text-text">{w.profession}</p>
        <p className="flex items-center gap-1 text-small text-muted">
          <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
          {w.location}
        </p>
      </div>
      <ButtonLink
        href={ROUTES.worker(w.workerId)}
        variant="outline"
        size="sm"
        fullWidth
        aria-label={t.viewProfileOf(w.displayName)}
      >
        {t.viewProfile}
      </ButtonLink>
    </article>
  );
}
