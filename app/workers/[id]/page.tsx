import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, ChevronRight, House } from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { DemoNote } from "@/components/ui/demo-note";
import { ContactUnlockPanel } from "@/components/workers/contact-unlock-panel";
import { SaveWorkerButton } from "@/components/account/save-worker-button";
import { CountView } from "@/components/workers/count-view";
import { ShareProfile } from "@/components/workers/share-profile";
import { WorkerCard } from "@/components/workers/worker-card";
import {
  WorkerProfileDetails,
  WorkerProfileHeader,
  WorkerProfileSkeleton,
} from "@/components/workers/worker-profile";
import { BROWSE_TEXT, PROFILE_TEXT, ROUTES } from "@/lib/constants";
import { getContactAccess } from "@/lib/services/contacts";
import { getSavedState } from "@/lib/services/saved-workers";
import { getSimilarWorkers, getWorkerProfile } from "@/lib/services/workers";
import { firstName } from "@/lib/worker-profile";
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
  const similar = await getSimilarWorkers(worker, 4);
  const name = firstName(worker.displayName);

  return (
    <div className="flex flex-col gap-8 lg:gap-10">
      <div className="flex flex-col gap-4">
        <Breadcrumb name={worker.displayName} />
        {worker.isDemo ? <DemoNote /> : <CountView workerId={worker.id} />}
      </div>

      {/* Phones and tablets: header, contact and share, then About. Desktop: a sticky sidebar. */}
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start lg:gap-8">
        <WorkerProfileHeader
          worker={worker}
          saveAction={
            // Per customer and never cached: its own boundary, like the contact panel.
            <Suspense fallback={null}>
              <SaveHeart worker={worker} />
            </Suspense>
          }
        />
        <div className="flex flex-col gap-6 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div id="contact" className="scroll-mt-24">
            {/* Per customer and never cached: its own boundary so the public profile can stream first. */}
            <Suspense
              fallback={
                <ContactUnlockPanel
                  workerId={worker.id}
                  workerName={name}
                  priceSantim={worker.unlockPriceSantim}
                  access={null}
                />
              }
            >
              <ContactPanel worker={worker} name={name} />
            </Suspense>
          </div>
          <ShareProfile name={worker.displayName} profession={worker.profession} />
        </div>
        <WorkerProfileDetails worker={worker} />
      </div>

      <SimilarWorkers worker={worker} similar={similar} />
    </div>
  );
}

async function ContactPanel({ worker, name }: { worker: WorkerProfile; name: string }) {
  const access = await getContactAccess(worker);
  return (
    <ContactUnlockPanel workerId={worker.id} workerName={name} priceSantim={worker.unlockPriceSantim} access={access} />
  );
}

async function SaveHeart({ worker }: { worker: WorkerProfile }) {
  if (worker.isDemo) return null;
  const state = await getSavedState(worker.id);
  if (state === "unavailable") return null;
  return (
    <SaveWorkerButton
      workerId={worker.id}
      name={worker.displayName}
      saved={state === "saved"}
      signedOut={state === "signed-out"}
      tone="outline"
    />
  );
}

function Breadcrumb({ name }: { name: string }) {
  return (
    <nav aria-label={BROWSE_TEXT.breadcrumbLabel}>
      <ol className="flex flex-wrap items-center gap-1.5 text-small text-navy">
        <li>
          <Link
            href={ROUTES.browse}
            className="relative inline-flex items-center gap-2 rounded-sm before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:text-green-700 hover:underline"
          >
            <House aria-hidden="true" className="size-4 text-green-700" />
            {BROWSE_TEXT.title}
          </Link>
        </li>
        <li aria-hidden="true">
          <ChevronRight className="size-4 text-muted" />
        </li>
        <li aria-current="page" className="min-w-0 truncate font-semibold">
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
    <section aria-labelledby="similar-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="similar-title" className="flex items-center gap-3 text-h3 font-bold">
          <span aria-hidden="true" className="h-7 w-1 rounded-full bg-green" />
          {t.title}
        </h2>
        <ButtonLink
          href={ROUTES.browseCategory(worker.categorySlug)}
          variant="outline"
          size="md"
          trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
        >
          {t.viewAll}
        </ButtonLink>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {similar.map((w) => (
          <li key={w.id} className="grid">
            <WorkerCard worker={w} layout="side" />
          </li>
        ))}
      </ul>
    </section>
  );
}
