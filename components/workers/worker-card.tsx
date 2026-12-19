import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BadgeCheck, BriefcaseBusiness, CalendarDays, Lock, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { HOME_TEXT, PROFILE_TEXT, ROUTES, UI_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/worker-profile";
import type { WorkerSummary } from "@/types";
import { PriceLabel } from "./price-label";
import { VerificationBadge } from "./verification-badge";

export type WorkerCardProps = {
  worker: WorkerSummary;
  /**
   * "stacked" (default): photo on top at every size. "row": below sm the
   * approved mobile card (inset photo on the left, details in the middle,
   * a solid Unlock Contact button on the right); from sm up the stacked card.
   * "list": below sm the "row" card; from sm up one wide card per row (photo
   * left, details in the middle, price and Unlock Contact on the right).
   * "side": photo on the left at every size, details, price and a small
   * Unlock Contact pill on the right (Similar Professionals on a profile).
   */
  layout?: "stacked" | "row" | "list" | "side";
  /** "lg": bigger name and price, as on the design system board. */
  size?: "md" | "lg";
  /**
   * Optional control beside the name (for example a save button). Leave it
   * out until the action actually works: no placeholder controls.
   */
  action?: ReactNode;
  /** Design system page only: show the hover look. */
  forceState?: "hover";
  /**
   * Tighter padding and smaller details from xl up, for the five-column
   * featured row, so price and Unlock Contact stay on one line.
   */
  compact?: boolean;
};

/** Public worker card. Never receives or shows a phone number. */
export function WorkerCard({
  worker,
  layout = "stacked",
  size = "md",
  action,
  forceState,
  compact = false,
}: WorkerCardProps) {
  if (layout === "side") return <WorkerSideCard worker={worker} forceState={forceState} />;
  if (layout === "list") {
    return (
      <>
        <div className="grid sm:hidden">
          <WorkerCard worker={worker} layout="row" action={action} />
        </div>
        <WorkerListCard worker={worker} action={action} />
      </>
    );
  }
  const t = HOME_TEXT.featured;
  const href = ROUTES.worker(worker.id);
  const row = layout === "row";
  const lg = size === "lg" && !row;

  return (
    <article
      data-state={forceState}
      className={cn(
        "group flex h-full overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-border/60 transition-shadow duration-150 hover:shadow-card-hover data-[state=hover]:shadow-card-hover",
        row ? "flex-row sm:flex-col" : "flex-col",
      )}
    >
      <div
        className={cn(
          "relative bg-green-50",
          row
            ? "m-2 w-[28%] max-w-[104px] shrink-0 overflow-hidden rounded-xl sm:m-0 sm:aspect-[4/3] sm:w-auto sm:max-w-none sm:rounded-none"
            : "aspect-[4/3]",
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
            "absolute flex gap-1 sm:gap-2",
            row
              ? "inset-x-1.5 top-1.5 flex-col items-end sm:inset-x-3 sm:top-3 sm:flex-row sm:items-start sm:justify-between"
              : "inset-x-3 top-3 items-start justify-between",
          )}
        >
          {worker.isDemo ? (
            <Badge
              tone="info"
              className={cn(row && "max-sm:order-last max-sm:px-2 max-sm:py-0.5 max-sm:text-[0.6875rem]")}
            >
              {UI_TEXT.demo.badge}
            </Badge>
          ) : (
            <span className={cn(row && "hidden sm:block")} />
          )}
          <VerificationBadge
            status={worker.verificationStatus}
            appearance="outline"
            size={lg ? "md" : "sm"}
            className={cn(
              row && "max-sm:px-2 max-sm:py-0.5 max-sm:text-[0.6875rem]",
            )}
          />
        </div>
      </div>

      <div
        className={cn(
          "flex min-w-0 flex-1",
          row
            ? "items-center gap-2 py-2.5 pr-2.5 pl-1 max-[359px]:flex-col max-[359px]:items-stretch sm:flex-col sm:items-stretch sm:gap-2.5 sm:p-4"
            : cn("flex-col gap-2.5", lg ? "p-5" : "p-4"),
          compact && "xl:px-3",
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <h3
              className={cn(
                "min-w-0 font-bold break-words text-navy",
                row ? "text-h4 sm:text-body" : lg ? "text-h4 font-bold" : "text-body",
              )}
            >
              <Link
                href={href}
                className="relative rounded-sm before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:text-green"
              >
                {worker.displayName}
              </Link>
            </h3>
            {action && <div className="-mt-1.5 -mr-1.5 shrink-0">{action}</div>}
          </div>
          <dl
            className={cn(
              "flex flex-col gap-1.5 text-text",
              row ? "text-caption sm:text-small" : lg ? "text-body" : "text-small",
              compact && "xl:text-caption",
            )}
          >
            <div className="flex items-start gap-2">
              <dt className="pt-0.5">
                <BriefcaseBusiness aria-hidden="true" className="size-4 text-navy" />
                <span className="sr-only">{t.professionLabel}</span>
              </dt>
              <dd className="min-w-0">
                {worker.profession} · {t.experience(worker.yearsExperience)}
                {worker.specialization && <span className="block text-muted">{worker.specialization}</span>}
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

          {/* Phones, row layout: the price ends the details column; the button sits beside it. */}
          {row && <PriceLabel amountSantim={worker.unlockPriceSantim} size="lg" tone="green" className="sm:hidden" />}
          <div className={cn("mt-auto flex flex-wrap items-center justify-between gap-2 pt-2", row && "max-sm:hidden")}>
            <PriceLabel
              amountSantim={worker.unlockPriceSantim}
              size={lg ? "xl" : "lg"}
              tone="green"
              className={cn(compact && "xl:[&>span]:text-body")}
            />
            <Link
              href={ROUTES.workerContact(worker.id)}
              aria-label={t.unlockFor(worker.displayName)}
              className={buttonClasses({
                variant: "secondary",
                size: "sm",
                className: cn("ml-auto px-3", compact && "xl:gap-1 xl:px-2.5 xl:text-caption"),
              })}
            >
              <Lock aria-hidden="true" className="size-4" />
              {t.unlock}
            </Link>
          </div>
        </div>
        {row && (
          <Link
            href={ROUTES.workerContact(worker.id)}
            aria-label={t.unlockFor(worker.displayName)}
            // Own classes rather than buttonClasses: a two-line label needs a flexible height.
            className="inline-flex min-h-12 w-[6.25rem] shrink-0 items-center justify-center gap-1.5 rounded-control bg-green px-2.5 py-2 text-left text-small leading-tight font-semibold text-white shadow-glow-green transition-colors hover:bg-green-hover max-[359px]:w-full sm:hidden"
          >
            <Lock aria-hidden="true" className="size-4 shrink-0" />
            {t.unlock}
          </Link>
        )}
      </div>
    </article>
  );
}

/** The wide list-view card, from sm up (the caller shows the row card below sm). */
function WorkerListCard({ worker, action }: { worker: WorkerSummary; action?: ReactNode }) {
  const t = HOME_TEXT.featured;
  const href = ROUTES.worker(worker.id);
  return (
    <article className="group hidden overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-border/60 transition-shadow duration-150 hover:shadow-card-hover sm:flex">
      <div className="relative w-44 shrink-0 self-stretch bg-green-50 md:w-52">
        {worker.photoUrl ? (
          <Image
            src={worker.photoUrl}
            alt={t.photoAlt(worker.displayName, worker.profession)}
            fill
            sizes="208px"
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
        {worker.isDemo && (
          <Badge tone="info" className="absolute top-3 left-3">
            {UI_TEXT.demo.badge}
          </Badge>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-5 md:flex-row md:items-center md:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h3 className="min-w-0 text-h4 font-bold break-words text-navy">
              <Link
                href={href}
                className="relative rounded-sm before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:text-green"
              >
                {worker.displayName}
              </Link>
            </h3>
            <VerificationBadge status={worker.verificationStatus} appearance="outline" size="sm" />
            {action && <div className="ml-auto shrink-0">{action}</div>}
          </div>
          <dl className="grid gap-x-6 gap-y-1.5 text-small text-text lg:grid-cols-2">
            <div className="flex items-start gap-2">
              <dt className="pt-0.5">
                <BriefcaseBusiness aria-hidden="true" className="size-4 text-navy" />
                <span className="sr-only">{t.professionLabel}</span>
              </dt>
              <dd className="min-w-0">
                {worker.profession} · {t.experience(worker.yearsExperience)}
                {worker.specialization && <span className="block text-muted">{worker.specialization}</span>}
              </dd>
            </div>
            <div className="flex items-start gap-2">
              <dt className="pt-0.5">
                <MapPin aria-hidden="true" className="size-4 text-green" />
                <span className="sr-only">{t.locationLabel}</span>
              </dt>
              <dd className="min-w-0 text-muted">{worker.location}</dd>
            </div>
            <div className="flex items-start gap-2">
              <dt className="pt-0.5">
                <CalendarDays aria-hidden="true" className="size-4 text-green" />
                <span className="sr-only">{PROFILE_TEXT.facts.availability}</span>
              </dt>
              <dd className="min-w-0 text-muted">{PROFILE_TEXT.availability[worker.availability]}</dd>
            </div>
          </dl>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 md:flex-col md:items-end md:justify-center">
          <PriceLabel amountSantim={worker.unlockPriceSantim} size="lg" tone="green" />
          <Link
            href={ROUTES.workerContact(worker.id)}
            aria-label={t.unlockFor(worker.displayName)}
            className={buttonClasses({ variant: "secondary", size: "sm", className: "px-3" })}
          >
            <Lock aria-hidden="true" className="size-4" />
            {t.unlock}
          </Link>
        </div>
      </div>
    </article>
  );
}

/** Photo on the left at every size; used for Similar Professionals. */
function WorkerSideCard({ worker, forceState }: { worker: WorkerSummary; forceState?: "hover" }) {
  const t = HOME_TEXT.featured;
  const verified = worker.verificationStatus === "verified";
  return (
    <article
      data-state={forceState}
      className="flex h-full overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-border/60 transition-shadow duration-150 hover:shadow-card-hover data-[state=hover]:shadow-card-hover"
    >
      <div className="relative m-2 w-24 shrink-0 overflow-hidden rounded-xl bg-green-50 sm:w-28">
        {worker.photoUrl ? (
          <Image
            src={worker.photoUrl}
            alt={t.photoAlt(worker.displayName, worker.profession)}
            fill
            sizes="112px"
            className="object-cover object-[center_22%]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center text-h3 font-extrabold text-green"
          >
            {initials(worker.displayName)}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-3 pr-3 pl-1">
        <h3 className="flex min-w-0 items-center gap-1.5 text-body font-bold break-words text-navy">
          <Link
            href={ROUTES.worker(worker.id)}
            className="relative min-w-0 rounded-sm before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:text-green"
          >
            {worker.displayName}
          </Link>
          {verified && (
            <span role="img" aria-label={UI_TEXT.verification.verified} className="inline-flex shrink-0">
              <BadgeCheck aria-hidden="true" className="size-5 fill-green text-white" />
            </span>
          )}
        </h3>
        {(!verified || worker.isDemo) && (
          <div className="flex flex-wrap gap-1.5">
            {!verified && <VerificationBadge status={worker.verificationStatus} />}
            {worker.isDemo && <Badge tone="info">{UI_TEXT.demo.badge}</Badge>}
          </div>
        )}
        <dl className="flex flex-col gap-1 text-small">
          <div>
            <dt className="sr-only">{t.professionLabel}</dt>
            <dd className="text-text">
              {worker.profession}
              {worker.specialization && <span className="block text-muted">{worker.specialization}</span>}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>
              <MapPin aria-hidden="true" className="size-4 text-green" />
              <span className="sr-only">{t.locationLabel}</span>
            </dt>
            <dd className="min-w-0 text-caption text-muted">{worker.location}</dd>
          </div>
        </dl>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pt-1.5">
          <PriceLabel amountSantim={worker.unlockPriceSantim} tone="green" />
          <Link
            href={ROUTES.workerContact(worker.id)}
            aria-label={t.unlockFor(worker.displayName)}
            className="relative inline-flex h-8 items-center gap-1.5 rounded-full bg-green-50 px-3 text-caption font-semibold whitespace-nowrap text-green-700 transition-colors duration-150 before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:bg-green-100"
          >
            <Lock aria-hidden="true" className="size-3.5" />
            {t.unlock}
          </Link>
        </div>
      </div>
    </article>
  );
}
