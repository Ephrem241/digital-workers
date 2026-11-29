import Image from "next/image";
import Link from "next/link";
import { BriefcaseBusiness, Lock, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { HOME_TEXT, ROUTES, UI_TEXT } from "@/lib/constants";
import type { WorkerSummary } from "@/types";
import { PriceLabel } from "./price-label";
import { VerificationBadge } from "./verification-badge";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Public worker card. Never receives or shows a phone number. */
export function WorkerCard({ worker }: { worker: WorkerSummary }) {
  const t = HOME_TEXT.featured;
  const href = ROUTES.worker(worker.id);

  return (
    <article className="flex flex-col overflow-hidden rounded-card border border-border bg-surface shadow-sm transition-shadow hover:shadow-md">
      <div className="relative aspect-[16/9] bg-green-50 sm:aspect-[4/3]">
        {worker.photoUrl ? (
          <Image
            src={worker.photoUrl}
            alt={t.photoAlt(worker.displayName, worker.profession)}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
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
          <VerificationBadge status={worker.verificationStatus} />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <h3 className="text-h4">
          <Link href={href} className="rounded-sm hover:text-green">
            {worker.displayName}
          </Link>
        </h3>
        <dl className="flex flex-col gap-1.5 text-small text-muted">
          <div className="flex items-center gap-2">
            <dt>
              <BriefcaseBusiness aria-hidden="true" className="size-4 text-navy" />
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
            <dd>{worker.location}</dd>
          </div>
        </dl>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
          <PriceLabel amountSantim={worker.unlockPriceSantim} size="lg" />
          <Link
            href={href}
            aria-label={t.unlockFor(worker.displayName)}
            className={buttonClasses({ variant: "secondary", size: "sm", className: "rounded-full" })}
          >
            <Lock aria-hidden="true" className="size-4" />
            {t.unlock}
          </Link>
        </div>
      </div>
    </article>
  );
}
