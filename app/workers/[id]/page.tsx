import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { DemoNote } from "@/components/ui/demo-note";
import { SectionHeading } from "@/components/ui/section-heading";
import { ContactUnlockPanel } from "@/components/workers/contact-unlock-panel";
import { WorkerCard } from "@/components/workers/worker-card";
import {
  WorkerProfileDetails,
  WorkerProfileHeader,
  WorkerProfileSkeleton,
} from "@/components/workers/worker-profile";
import { BROWSE_TEXT, NAV_TEXT, PROFILE_TEXT, ROUTES } from "@/lib/constants";
import { getContactAccess } from "@/lib/services/contacts";
import { getSimilarWorkers, getWorkerProfile } from "@/lib/services/workers";
import type { WorkerProfile, WorkerSummary } from "@/types";

export async function generateMetadata({ params }: PageProps<"/workers/[id]">): Promise<Metadata> {
  const { id } = await params;
  const worker = await getWorkerProfile(id);
  if (!worker) return { title: PROFILE_TEXT.notFound.title, robots: { index: false } };

  const t = PROFILE_TEXT;
  return {
    title: t.metaTitle(worker.displayName, worker.profession, worker.location),
    description: t.metaDescription(worker.displayName, worker.profession, worker.location),
    // Demo profiles must never be indexed.
    robots: worker.isDemo ? { index: false } : undefined,
  };
}

export default function WorkerProfilePage({ params }: PageProps<"/workers/[id]">) {
  return (
    <>
      <SiteHeader currentHref={ROUTES.browse} />
      <main id="main" className="flex-1 pt-6 pb-16 lg:pt-8 lg:pb-24">
        <Container>
          <Suspense fallback={<WorkerProfileSkeleton />}>
            {params.then(({ id }) => (
              <WorkerProfileContent id={id} />
            ))}
          </Suspense>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}

async function WorkerProfileContent({ id }: { id: string }) {
  const worker = await getWorkerProfile(id);
  if (!worker) notFound();
  const similar = await getSimilarWorkers(worker);

  return (
    <div className="flex flex-col gap-8 lg:gap-10">
      <Breadcrumb name={worker.displayName} />
      {worker.isDemo && <DemoNote />}

      {/* On mobile the contact panel follows the header; on desktop it is a sticky sidebar. */}
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-8">
        <WorkerProfileHeader worker={worker} />
        <div
          id="contact"
          className="scroll-mt-24 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1"
        >
          {/* Per customer and never cached: its own boundary so the public profile can stream first. */}
          <Suspense
            fallback={
              <ContactUnlockPanel workerId={worker.id} priceSantim={worker.unlockPriceSantim} access={null} />
            }
          >
            <ContactPanel worker={worker} />
          </Suspense>
        </div>
        <WorkerProfileDetails worker={worker} />
      </div>

      <SimilarWorkers worker={worker} similar={similar} />
    </div>
  );
}

async function ContactPanel({ worker }: { worker: WorkerProfile }) {
  const access = await getContactAccess(worker);
  return <ContactUnlockPanel workerId={worker.id} priceSantim={worker.unlockPriceSantim} access={access} />;
}

function Breadcrumb({ name }: { name: string }) {
  return (
    <nav aria-label={BROWSE_TEXT.breadcrumbLabel}>
      <ol className="flex flex-wrap items-center gap-1 text-small text-muted">
        <li>
          <Link href={ROUTES.home} className="rounded-sm hover:text-green-700 hover:underline">
            {NAV_TEXT.links[0].label}
          </Link>
        </li>
        <li aria-hidden="true">
          <ChevronRight className="size-4" />
        </li>
        <li>
          <Link href={ROUTES.browse} className="rounded-sm hover:text-green-700 hover:underline">
            {BROWSE_TEXT.title}
          </Link>
        </li>
        <li aria-hidden="true">
          <ChevronRight className="size-4" />
        </li>
        <li aria-current="page" className="min-w-0 truncate font-semibold text-navy">
          {name}
        </li>
      </ol>
    </nav>
  );
}

function SimilarWorkers({
  worker,
  similar,
}: {
  worker: WorkerProfile;
  similar: readonly WorkerSummary[];
}) {
  if (similar.length === 0) return null;
  const t = PROFILE_TEXT.similar;

  return (
    <section aria-labelledby="similar-title" className="flex flex-col gap-6 border-t border-border pt-8 lg:pt-10">
      <SectionHeading
        id="similar-title"
        title={t.title}
        className="[&_h2]:text-h3"
        action={
          <ButtonLink
            href={ROUTES.browseCategory(worker.categorySlug)}
            variant="outline"
            size="md"
            className="self-start rounded-full sm:self-auto"
            trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
          >
            {t.viewAll}
          </ButtonLink>
        }
      />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        {similar.map((w) => (
          <li key={w.id} className="grid">
            <WorkerCard worker={w} />
          </li>
        ))}
      </ul>
    </section>
  );
}
