import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { BrowseFilters } from "@/components/search/browse-filters";
import { Container } from "@/components/ui/container";
import { WorkerResults, WorkerResultsSkeleton } from "@/components/workers/worker-results";
import { BROWSE_TEXT, LOCATIONS, NAV_TEXT, ROUTES } from "@/lib/constants";
import { getCategories } from "@/lib/services/categories";
import { searchWorkers } from "@/lib/services/workers";
import { browseHref, parseWorkerSearchParams, type RawSearchParams } from "@/lib/worker-search";

export const metadata: Metadata = {
  title: BROWSE_TEXT.title,
  description: BROWSE_TEXT.description,
};

type BrowsePageProps = { searchParams: Promise<RawSearchParams> };

export default function BrowsePage({ searchParams }: BrowsePageProps) {
  return (
    <>
      <SiteHeader currentHref={ROUTES.browse} />
      <main id="main" className="flex-1 pb-16 lg:pb-24">
        <div className="border-b border-border bg-surface py-8 lg:py-12">
          <Container className="flex flex-col gap-3">
            <nav aria-label={BROWSE_TEXT.breadcrumbLabel}>
              <ol className="flex items-center gap-1 text-small text-muted">
                <li>
                  <Link href={ROUTES.home} className="rounded-sm hover:text-green-700 hover:underline">
                    {NAV_TEXT.links[0].label}
                  </Link>
                </li>
                <li aria-hidden="true">
                  <ChevronRight className="size-4" />
                </li>
                <li aria-current="page" className="font-semibold text-navy">
                  {BROWSE_TEXT.title}
                </li>
              </ol>
            </nav>
            <h1 className="text-h2">{BROWSE_TEXT.title}</h1>
            <p className="max-w-2xl text-body-lg text-muted">{BROWSE_TEXT.description}</p>
          </Container>
        </div>

        <Container className="pt-8 lg:pt-10">
          <Suspense fallback={<WorkerResultsSkeleton />}>
            <BrowseContent searchParams={searchParams} />
          </Suspense>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}

async function BrowseContent({ searchParams }: BrowsePageProps) {
  const categories = await getCategories();
  const params = parseWorkerSearchParams(await searchParams, {
    categories: categories.map((c) => c.slug),
    locations: LOCATIONS.map((l) => l.value),
  });
  const result = await searchWorkers(params, categories);

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr] lg:items-start lg:gap-8">
      {/* Remount when the URL changes so the form shows the current filters. */}
      <BrowseFilters key={browseHref(params)} params={params} categories={categories} />
      <WorkerResults result={result} params={params} categories={categories} />
    </div>
  );
}
