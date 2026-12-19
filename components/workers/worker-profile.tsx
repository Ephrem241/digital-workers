import Image from "next/image";
import type { ReactNode } from "react";
import { BadgeCheck, CalendarCheck, CircleCheck, Clock, MapPin, ShieldCheck, Users } from "lucide-react";
import { CategoryIcon } from "@/components/categories/category-icon";
import { Badge } from "@/components/ui/badge";
import { PROFILE_TEXT, UI_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { firstName, firstParagraph, initials, paragraphs } from "@/lib/worker-profile";
import type { WorkerProfile } from "@/types";
import { VerificationBadge } from "./verification-badge";

/** Card surface shared by the profile's cards. */
export const profileCardClasses = "rounded-card border border-border bg-surface shadow-card";

/**
 * Photo, name, key facts, intro, skills and highlights. Holds the page's
 * only h1. Shows only data we hold: no ratings, reviews or live availability.
 */
export function WorkerProfileHeader({
  worker,
  saveAction,
  photo,
}: {
  worker: WorkerProfile;
  /** The favourite heart, streamed per customer by the page (spec 0007). */
  saveAction?: ReactNode;
  /** Replaces the public photo, for example the private original in the admin preview (spec 0012). */
  photo?: ReactNode;
}) {
  const t = PROFILE_TEXT;
  const verified = worker.verificationStatus === "verified";
  const intro = firstParagraph(worker.bio);
  const tags = [...worker.skills, ...worker.languages];

  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,15rem)_1fr] lg:grid-cols-[minmax(0,14rem)_1fr] xl:grid-cols-[17.5rem_1fr_14rem]">
      <div className="relative aspect-square w-full max-w-[24rem] overflow-hidden rounded-card bg-green-50 shadow-card">
        {photo ?? (worker.photoUrl ? (
          <Image
            src={worker.photoUrl}
            alt={t.photoAlt(worker.displayName, worker.profession, worker.location)}
            fill
            sizes="(min-width: 640px) 280px, 100vw"
            preload
            className="object-cover object-[center_22%]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center text-display font-extrabold text-green"
          >
            {initials(worker.displayName)}
          </span>
        ))}
        <VerificationBadge
          status={worker.verificationStatus}
          appearance="outline"
          size="md"
          className="absolute top-3 right-3"
        />
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col items-start gap-3">
          <div className="flex w-full items-start justify-between gap-3">
            <h1 className="flex min-w-0 flex-wrap items-center gap-x-2 text-h1 font-bold break-words">
              {worker.displayName}
              {verified && (
                <span role="img" aria-label={t.verifiedMark} className="inline-flex">
                  <BadgeCheck aria-hidden="true" className="size-7 fill-green text-white" />
                </span>
              )}
            </h1>
            {saveAction}
          </div>
          <p className="inline-flex items-center gap-2 rounded-full bg-green-50 px-3.5 py-1.5 font-semibold text-green-700">
            <CategoryIcon slug={worker.categorySlug} className="size-4 shrink-0" />
            {worker.profession}
          </p>
          {worker.specialization && (
            <p className="text-small text-muted">
              <span className="sr-only">{t.specialization}: </span>
              {worker.specialization}
            </p>
          )}
          {worker.isDemo && <Badge tone="info">{UI_TEXT.demo.badge}</Badge>}
        </div>

        <dl aria-label={t.facts.label} className="flex flex-col gap-2.5">
          <Fact icon={<Clock />} label={t.facts.experience} value={t.yearsExp(worker.yearsExperience)} />
          <Fact icon={<MapPin />} label={t.facts.location} value={worker.location} />
          <Fact
            icon={<CalendarCheck />}
            label={t.facts.availability}
            value={t.availability[worker.availability]}
          />
        </dl>

        {intro && <p className="line-clamp-3 text-muted">{intro}</p>}

        {tags.length > 0 && (
          <section aria-labelledby="skills-title" className="flex flex-col gap-2.5">
            <h2 id="skills-title" className="text-body font-bold">
              {t.skillsAndLanguages}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {tags.map((tag, i) => (
                <li
                  key={`${tag}-${i}`}
                  className="inline-flex h-8 items-center rounded-full bg-green-50 px-3.5 text-small font-semibold text-green-700"
                >
                  {tag}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <ProfileHighlights worker={worker} className="sm:col-span-2 xl:col-span-1" />
    </div>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3">
      <dt className="inline-flex shrink-0 text-green [&_svg]:size-5">
        <span aria-hidden="true" className="contents">
          {icon}
        </span>
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
}

type Highlight = { key: string; icon: ReactNode; title: string; text?: string };

/** The four tiles beside the details. Every claim comes from the worker's record. */
export function ProfileHighlights({ worker, className }: { worker: WorkerProfile; className?: string }) {
  const t = PROFILE_TEXT.highlights;
  const items: Highlight[] = [];
  if (worker.verificationStatus === "verified") {
    items.push({ key: "verified", icon: <ShieldCheck />, ...t.verified });
  }
  items.push(
    { key: "experience", icon: <Users />, title: t.experience(worker.yearsExperience) },
    { key: "location", icon: <MapPin />, title: worker.location },
    { key: "availability", icon: <CalendarCheck />, title: PROFILE_TEXT.availability[worker.availability] },
  );

  return (
    <ul aria-label={t.label} className={cn("grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-1", className)}>
      {items.map((item) => (
        <li key={item.key} className={cn(profileCardClasses, "flex items-center gap-4 px-5 py-4")}>
          <span aria-hidden="true" className="inline-flex shrink-0 text-green [&_svg]:size-8">
            {item.icon}
          </span>
          <p className="flex min-w-0 flex-col leading-snug break-words text-navy">
            <span>{item.title}</span>
            {item.text && <span>{item.text}</span>}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** About text with the Key Information box. */
export function WorkerProfileDetails({ worker }: { worker: WorkerProfile }) {
  const t = PROFILE_TEXT;
  const bio = paragraphs(worker.bio);

  return (
    <section
      aria-labelledby="about-title"
      className={cn(profileCardClasses, "grid gap-6 p-5 sm:p-6 md:grid-cols-[1fr_minmax(0,19rem)] md:gap-8 lg:grid-cols-1 lg:p-8 xl:grid-cols-[1fr_minmax(0,19rem)]")}
    >
      <div className="flex min-w-0 flex-col gap-3">
        <h2 id="about-title" className="text-h3 font-bold">
          {t.about(firstName(worker.displayName))}
        </h2>
        {bio.map((p, i) => (
          <p key={i} className="max-w-prose whitespace-pre-line">
            {p}
          </p>
        ))}
      </div>

      <div className="flex flex-col gap-3 self-start rounded-control bg-green-50 p-5">
        <h3 className="text-body font-bold">{t.keyInfo.title}</h3>
        <ul className="flex flex-col gap-2.5">
          <KeyInfo>{t.keyInfo.experience(worker.yearsExperience)}</KeyInfo>
          {worker.languages.length > 0 && <KeyInfo>{t.keyInfo.languages(worker.languages.join(", "))}</KeyInfo>}
          <KeyInfo>{t.keyInfo.availability(t.availability[worker.availability])}</KeyInfo>
          <KeyInfo>{t.keyInfo.location(worker.location)}</KeyInfo>
        </ul>
      </div>
    </section>
  );
}

function KeyInfo({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 fill-green text-green-50" />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

/** Placeholder with the final layout's shape while the profile streams in. */
export function WorkerProfileSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <p className="sr-only" role="status">
        {PROFILE_TEXT.loading}
      </p>
      <div aria-hidden="true" className="h-5 w-48 animate-pulse rounded-full bg-surface-muted" />
      <div aria-hidden="true" className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:gap-8">
        <div className="flex flex-col gap-6">
          <div className="grid gap-6 sm:grid-cols-[15rem_1fr] lg:grid-cols-[14rem_1fr] xl:grid-cols-[17.5rem_1fr_14rem]">
            <div className="aspect-square w-full max-w-[24rem] animate-pulse rounded-card bg-surface-muted" />
            <div className="flex flex-col gap-4">
              <div className="h-10 w-2/3 animate-pulse rounded-full bg-surface-muted" />
              <div className="h-8 w-36 animate-pulse rounded-full bg-surface-muted" />
              <div className="h-20 animate-pulse rounded-xl bg-surface-muted" />
              <div className="h-16 animate-pulse rounded-xl bg-surface-muted" />
            </div>
            <div className="hidden flex-col gap-3 xl:flex">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-card bg-surface-muted" />
              ))}
            </div>
          </div>
          <div className="h-48 animate-pulse rounded-card bg-surface-muted" />
        </div>
        <div className="flex flex-col gap-6">
          <div className="h-80 animate-pulse rounded-card bg-surface-muted" />
          <div className="h-36 animate-pulse rounded-card bg-surface-muted" />
        </div>
      </div>
    </div>
  );
}
