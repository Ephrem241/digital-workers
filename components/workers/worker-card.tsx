import Image from "next/image";
import Link from "next/link";
import { Lock, MapPin, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { HOME_TEXT, ROUTES, UI_TEXT } from "@/lib/constants";
import { initials } from "@/lib/worker-profile";
import type { WorkerSummary } from "@/types";
import { PriceLabel } from "./price-label";
import { VerificationBadge } from "./verification-badge";

/** Public worker card. Never receives or shows a phone number. */
export function WorkerCard({ worker }: { worker: WorkerSummary }) {
  const t = HOME_TEXT.featured;
  const href = ROUTES.worker(worker.id);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-card bg-surface shadow-md ring-1 ring-border/60 transition-shadow hover:shadow-lg">
      <div className="relative aspect-[4/3] bg-green-50">
        {worker.photoUrl ? (
          <Image
            src={worker.photoUrl}
            alt={t.photoAlt(worker.displayName, worker.profession)}
            fill
            sizes="(min-width: 1280px) 300px, (min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            // Portraits: keep the face in frame rather than the middle.
            className="object-cover object-[center_22%]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center text-[2.5rem] font-extrabold text-green"
          >
            {initials(worker.displayName)}
          </span>
        )}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          {worker.isDemo ? <Badge tone="info">{UI_TEXT.demo.badge}</Badge> : <span />}
          <VerificationBadge
            status={worker.verificationStatus}
            className="bg-surface shadow-sm ring-1 ring-current"
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <h3 className="text-body font-bold text-navy">
          <Link href={href} className="rounded-sm hover:text-green">
            {worker.displayName}
          </Link>
        </h3>
        <dl className="flex flex-col gap-1.5 text-small text-text">
          <div className="flex items-center gap-2">
            <dt>
              <UserRound aria-hidden="true" className="size-4 text-navy" />
              <span className="sr-only">{t.professionLabel}</span>
            </dt>
            <dd>
              {worker.profession} · {t.experience(worker.yearsExperience)}
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <dt>
              <MapPin aria-hidden="true" className="size-4 text-green" />
              <span className="sr-only">{t.locationLabel}</span>
            </dt>
            <dd className="text-muted">{worker.location}</dd>
          </div>
        </dl>

        <div className="mt-auto flex items-center justify-between gap-3 pt-2">
          <PriceLabel amountSantim={worker.unlockPriceSantim} size="lg" tone="green" />
          <Link
            href={ROUTES.workerContact(worker.id)}
            aria-label={t.unlockFor(worker.displayName)}
            className={buttonClasses({ variant: "secondary", size: "sm", className: "rounded-full px-3.5" })}
          >
            <Lock aria-hidden="true" className="size-4" />
            {t.unlock}
          </Link>
        </div>
      </div>
    </article>
  );
}
