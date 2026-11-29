import Image from "next/image";
import type { ReactNode } from "react";
import { BriefcaseBusiness, CalendarClock, Languages, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PROFILE_TEXT, UI_TEXT } from "@/lib/constants";
import { firstName, initials } from "@/lib/worker-profile";
import type { WorkerProfile } from "@/types";
import { VerificationBadge } from "./verification-badge";

/** Name, photo, status and key facts. Holds the page's only h1. */
export function WorkerProfileHeader({ worker }: { worker: WorkerProfile }) {
  const t = PROFILE_TEXT;

  return (
    <Card className="flex flex-col gap-6 sm:flex-row sm:items-start">
      <div className="relative size-28 shrink-0 overflow-hidden rounded-card bg-green-50 sm:size-36">
        {worker.photoUrl ? (
          <Image
            src={worker.photoUrl}
            alt={t.photoAlt(worker.displayName, worker.profession, worker.location)}
            fill
            sizes="144px"
            preload
            className="object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center text-h2 font-extrabold text-green"
          >
            {initials(worker.displayName)}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <VerificationBadge status={worker.verificationStatus} />
            {worker.isDemo && <Badge tone="info">{UI_TEXT.demo.badge}</Badge>}
          </div>
          <h1 className="text-h2 break-words">{worker.displayName}</h1>
          <p className="text-body-lg text-muted">{worker.profession}</p>
          <p className="text-small text-muted">{t.verificationNote[worker.verificationStatus]}</p>
        </div>

        <dl aria-label={t.facts.label} className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
          <Fact icon={<MapPin />} label={t.facts.location} value={worker.location} />
          <Fact
            icon={<BriefcaseBusiness />}
            label={t.facts.experience}
            value={t.facts.experienceValue(worker.yearsExperience)}
          />
          <Fact
            icon={<CalendarClock />}
            label={t.facts.availability}
            value={t.availability[worker.availability]}
          />
          <Fact icon={<Languages />} label={t.facts.languages} value={worker.languages.join(", ")} />
        </dl>
      </div>
    </Card>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-green-50 text-green [&_svg]:size-4"
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="text-caption text-muted">{label}</dt>
        <dd className="font-semibold break-words text-navy">{value}</dd>
      </div>
    </div>
  );
}

/** Bio and skills. */
export function WorkerProfileDetails({ worker }: { worker: WorkerProfile }) {
  const t = PROFILE_TEXT;

  return (
    <Card className="flex flex-col gap-6">
      <section aria-labelledby="about-title" className="flex flex-col gap-3">
        <h2 id="about-title" className="text-h4">
          {t.about(firstName(worker.displayName))}
        </h2>
        <p className="max-w-prose text-muted">{worker.bio}</p>
      </section>

      {worker.skills.length > 0 && (
        <section aria-labelledby="skills-title" className="flex flex-col gap-3 border-t border-border pt-5">
          <h2 id="skills-title" className="text-h4">
            {t.skills}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {worker.skills.map((s) => (
              <li
                key={s}
                className="rounded-full border border-border bg-background px-3 py-1.5 text-small font-semibold text-navy"
              >
                {s}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Card>
  );
}

/** Placeholder with the final layout's shape while the profile streams in. */
export function WorkerProfileSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:gap-8">
      <p className="sr-only" role="status">
        {PROFILE_TEXT.loading}
      </p>
      <div aria-hidden="true" className="flex flex-col gap-6">
        <div className="h-72 animate-pulse rounded-card bg-surface-muted sm:h-60" />
        <div className="h-56 animate-pulse rounded-card bg-surface-muted" />
      </div>
      <div aria-hidden="true" className="h-96 animate-pulse rounded-card bg-surface-muted" />
    </div>
  );
}
