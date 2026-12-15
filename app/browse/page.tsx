import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { BrowseBanner } from "@/components/search/browse-banner";
import { BrowseFilters } from "@/components/search/browse-filters";
import { Container } from "@/components/ui/container";
import { WorkerResults, WorkerResultsSkeleton } from "@/components/workers/worker-results";
import { BROWSE_TEXT, LOCATIONS, ROUTES } from "@/lib/constants";
import { getCategories } from "@/lib/services/categories";
import { getCategoryCounts, searchWorkers } from "@/lib/services/workers";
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
        <Container className="pt-4 lg:pt-6">
          <BrowseBanner />
        </Container>
        <Container className="pt-6 lg:pt-8">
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
  const [result, counts] = await Promise.all([
    searchWorkers(params, categories),
    getCategoryCounts(params, categories),
  ]);

  return (
    <div className="grid gap-6 lg:grid-cols-[16.5rem_1fr] lg:items-start">
      {/* Remount when the URL changes so the form shows the current filters. */}
      <BrowseFilters key={browseHref(params)} params={params} categories={categories} counts={counts} />
      <WorkerResults result={result} params={params} categories={categories} />
    </div>
  );
}
