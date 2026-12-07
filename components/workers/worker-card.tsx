import Image from "next/image";
import Link from "next/link";
import { Lock, MapPin, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { HOME_TEXT, ROUTES, UI_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/worker-profile";
import type { WorkerSummary } from "@/types";
import { PriceLabel } from "./price-label";
import { VerificationBadge } from "./verification-badge";

export type WorkerCardProps = {
  worker: WorkerSummary;
  /**
   * "stacked" (default): photo on top at every size. "row": below sm the
   * photo sits on the left and the details on the right, so a phone shows
   * more workers at once; from sm up it is the stacked card.
   */
  layout?: "stacked" | "row";
};

/** Public worker card. Never receives or shows a phone number. */
export function WorkerCard({ worker, layout = "stacked" }: WorkerCardProps) {
  const t = HOME_TEXT.featured;
  const href = ROUTES.worker(worker.id);
  const row = layout === "row";

  return (
    <article
      className={cn(
        "group flex h-full overflow-hidden rounded-card bg-surface shadow-md ring-1 ring-border/60 transition-shadow hover:shadow-lg",
        row ? "flex-row sm:flex-col" : "flex-col",
      )}
    >
      <div
        className={cn(
          "relative bg-green-50",
          row ? "w-32 shrink-0 min-[400px]:w-36 sm:aspect-[4/3] sm:w-auto" : "aspect-[4/3]",
        )}
      >
        {worker.photoUrl ? (
          <Image
            src={worker.photoUrl}
            alt={t.photoAlt(worker.displayName, worker.profession)}
            fill
            sizes={
              row
                ? "(min-width: 1280px) 300px, (min-width: 1024px) 25vw, (min-width: 640px) 50vw, 144px"
                : "(min-width: 1280px) 300px, (min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            }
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
        <div
          className={cn(
            "absolute flex gap-2",
            row
              ? "inset-x-2 top-2 flex-col items-start sm:inset-x-3 sm:top-3 sm:flex-row sm:justify-between"
              : "inset-x-3 top-3 items-start justify-between",
          )}
        >
          {worker.isDemo ? <Badge tone="info">{UI_TEXT.demo.badge}</Badge> : <span className={cn(row && "hidden sm:block")} />}
          <VerificationBadge
            status={worker.verificationStatus}
            className={cn("bg-surface shadow-sm ring-1 ring-current", row && "max-sm:px-2")}
          />
        </div>
      </div>

      <div className={cn("flex min-w-0 flex-1 flex-col gap-2.5", row ? "p-3.5 sm:p-4" : "p-4")}>
        <h3 className="text-body font-bold break-words text-navy">
          <Link href={href} className="rounded-sm hover:text-green">
            {worker.displayName}
          </Link>
        </h3>
        <dl className="flex flex-col gap-1.5 text-small text-text">
          <div className="flex items-start gap-2">
            <dt className="pt-0.5">
              <UserRound aria-hidden="true" className="size-4 text-navy" />
              <span className="sr-only">{t.professionLabel}</span>
            </dt>
            <dd className="min-w-0">
              {worker.profession} · {t.experience(worker.yearsExperience)}
            </dd>
          </div>
          <div className="flex items-start gap-2">
            <dt className="pt-0.5">
              <MapPin aria-hidden="true" className="size-4 text-green" />
              <span className="sr-only">{t.locationLabel}</span>
            </dt>
            <dd className="min-w-0 text-muted">{worker.location}</dd>
          </div>
        </dl>

        <div
          className={cn(
            "mt-auto flex items-center justify-between gap-3 pt-2",
            row && "max-sm:flex-wrap max-sm:gap-2 max-sm:pt-1",
          )}
        >
          <PriceLabel amountSantim={worker.unlockPriceSantim} size="lg" tone="green" />
          <Link
            href={ROUTES.workerContact(worker.id)}
            aria-label={t.unlockFor(worker.displayName)}
            className={buttonClasses({
              variant: "secondary",
              size: "sm",
              className: cn("rounded-full px-3.5", row && "max-sm:min-h-11 max-sm:px-3"),
            })}
          >
            <Lock aria-hidden="true" className="size-4" />
            {t.unlock}
          </Link>
        </div>
      </div>
    </article>
  );
}
