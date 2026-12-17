import Image from "next/image";
import { BadgeCheck, BriefcaseBusiness, MapPin } from "lucide-react";
import type { CheckoutWorker } from "@/lib/checkout";
import { ACCOUNT_TEXT, CHECKOUT_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/worker-profile";

/** A worker's photo in a rounded square, or their initials. Decorative: the name is beside it. */
export function CheckoutPhoto({
  name,
  photo,
  sizes,
  className,
  onTint = false,
}: {
  name: string;
  photo: string | null;
  sizes: string;
  className?: string;
  /** On a light green card, so the initials tile stays visible. */
  onTint?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl text-h4 font-bold text-green-700",
        onTint ? "bg-surface" : "bg-green-50",
        className,
      )}
    >
      {photo ? <Image src={photo} alt="" fill sizes={sizes} className="object-cover" /> : initials(name)}
    </span>
  );
}

/** The worker's name with the verified tick (an icon with a text label). */
export function CheckoutWorkerName({ name, verified }: { name: string; verified: boolean }) {
  return (
    <>
      {name}
      {verified && (
        <BadgeCheck
          role="img"
          aria-hidden="false"
          aria-label={ACCOUNT_TEXT.contactActions.verified}
          className="ml-1.5 inline size-5 align-[-0.2em] text-green"
        />
      )}
    </>
  );
}

/**
 * The worker being unlocked, with the price. No rating: there is no rating
 * data, so the experience takes its place.
 */
export function CheckoutWorkerCard({
  worker: w,
  priceSantim,
}: {
  worker: CheckoutWorker;
  /** Left out when there is nothing to pay. */
  priceSantim?: number;
}) {
  const t = CHECKOUT_TEXT;
  return (
    <section
      aria-label={t.workerLabel}
      className="flex flex-col gap-4 rounded-card bg-surface p-4 shadow-card ring-1 ring-border/60 sm:flex-row sm:items-center sm:gap-6"
    >
      <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-6">
        <CheckoutPhoto name={w.displayName} photo={w.photo} sizes="192px" className="size-24 sm:size-36" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className="text-h3 font-bold break-words">
            <CheckoutWorkerName name={w.displayName} verified={w.verified} />
          </h2>
          <p className="text-body text-navy">{w.profession}</p>
          {w.location && (
            <p className="flex items-center gap-2 text-small text-text sm:text-body">
              <MapPin aria-hidden="true" className="size-4.5 shrink-0 text-green" />
              <span className="sr-only">{t.location}: </span>
              {w.location}
            </p>
          )}
          {w.yearsExperience !== null && (
            <p className="flex items-center gap-2 text-small text-text sm:text-body">
              <BriefcaseBusiness aria-hidden="true" className="size-4.5 shrink-0 text-green" />
              <span className="sr-only">{t.experience}: </span>
              {ACCOUNT_TEXT.compare.experience(w.yearsExperience)}
            </p>
          )}
        </div>
      </div>
      {priceSantim !== undefined && (
        <p className="flex items-center justify-between gap-3 border-t border-border pt-4 sm:min-w-44 sm:flex-col-reverse sm:justify-center sm:gap-1 sm:self-stretch sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
          <span className="text-small text-navy sm:text-body">{t.fee}</span>
          <span className="text-h2 font-extrabold whitespace-nowrap text-green tabular-nums lg:text-h1">
            {formatEtb(priceSantim)}
          </span>
        </p>
      )}
    </section>
  );
}
