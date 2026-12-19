import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, BriefcaseBusiness, Check, Heart, Lock, MapPin, Phone, Scale } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import type { SavedWorker } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/worker-profile";
import { RemoveFavoriteButton } from "./remove-favorite-button";

// Two buttons share the card: 44px tall on phones, tighter in four columns.
const ACTION = "max-sm:h-11 2xl:px-2";

/**
 * A saved worker on /account/favorites: public details, the unlock price, and
 * links to compare, view the profile or open the contact panel. No ratings
 * (there is no rating data) and no phone number.
 */
export function SavedWorkerCard({
  worker: w,
  selected,
  compareHref,
}: {
  worker: SavedWorker;
  selected: boolean;
  /** Adds or removes this worker. null when three others are already picked. */
  compareHref: string | null;
}) {
  const t = ACCOUNT_TEXT.favorites;
  const c = ACCOUNT_TEXT.compare;
  const ContactIcon = w.hasContact ? Phone : Lock;

  return (
    <article
      className={cn(
        "flex min-w-0 flex-1 flex-col justify-between gap-3 rounded-card bg-surface p-2.5 shadow-card ring-1",
        selected ? "ring-green" : "ring-border/60",
      )}
    >
      <div className="flex gap-3.5">
        <div className="relative min-h-40 w-28 shrink-0 self-stretch overflow-hidden rounded-xl bg-green-50 sm:w-32 lg:w-28 xl:w-32 2xl:w-24">
          {w.photo ? (
            <Image src={w.photo} alt="" fill sizes="192px" className="object-cover" />
          ) : (
            <span aria-hidden="true" className="flex size-full items-center justify-center text-h3 font-bold text-green-700">
              {initials(w.displayName)}
            </span>
          )}
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-green text-white"
          >
            <Heart className="size-3.5 fill-current" />
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 pt-1.5">
          <div className="flex w-full items-start justify-between gap-1">
            <h3 className="min-w-0 pt-0.5 text-h4 font-bold break-words text-navy 2xl:text-body 2xl:font-bold">
              {w.displayName}
              {w.verified && (
                <BadgeCheck
                  role="img"
                  aria-hidden="false"
                  aria-label={ACCOUNT_TEXT.contactActions.verified}
                  className="ml-1 inline size-4.5 text-green"
                />
              )}
            </h3>
            <RemoveFavoriteButton workerId={w.workerId} name={w.displayName} />
          </div>
          <p className="rounded-full bg-green-50 px-3 py-0.5 text-small font-medium text-green-700">{w.profession}</p>
          {w.specialization && <p className="text-small text-muted">{w.specialization}</p>}
          <p className="flex items-center gap-1.5 text-small text-text">
            <MapPin aria-hidden="true" className="size-4 shrink-0 text-green" />
            {w.location}
          </p>
          <p className="flex items-center gap-1.5 text-small text-text">
            <BriefcaseBusiness aria-hidden="true" className="size-4 shrink-0 text-green" />
            <span className="sr-only">{c.rows.experience}: </span>
            {c.experience(w.yearsExperience)}
          </p>
          <p className="text-h4 font-bold text-green tabular-nums">
            <span className="sr-only">{t.priceLabel}: </span>
            {formatEtb(w.unlockPriceSantim)}
          </p>
          <Link
            href={ROUTES.workerContact(w.workerId)}
            aria-label={w.hasContact ? t.viewContactOf(w.displayName) : t.unlockOf(w.displayName)}
            className="relative inline-flex items-center gap-1.5 rounded-sm text-small font-semibold text-green before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:text-green-700 hover:underline"
          >
            <ContactIcon aria-hidden="true" className="size-3.5" />
            {w.hasContact ? t.viewContact : t.unlock}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {compareHref ? (
          <ButtonLink
            href={compareHref}
            scroll={false}
            variant={selected ? "secondary" : "outline"}
            size="sm"
            aria-label={selected ? c.addedOf(w.displayName) : c.addOf(w.displayName)}
            leadingIcon={selected ? <Check aria-hidden="true" /> : <Scale aria-hidden="true" />}
            className={ACTION}
          >
            {selected ? c.added : c.add}
          </ButtonLink>
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled
            aria-label={c.addOf(w.displayName)}
            aria-describedby="compare-full"
            leadingIcon={<Scale aria-hidden="true" />}
            className={ACTION}
          >
            {c.add}
          </Button>
        )}
        <ButtonLink
          href={ROUTES.worker(w.workerId)}
          size="sm"
          aria-label={t.viewProfileOf(w.displayName)}
          trailingIcon={<ArrowRight aria-hidden="true" />}
          className={ACTION}
        >
          {t.viewProfile}
        </ButtonLink>
      </div>
    </article>
  );
}
