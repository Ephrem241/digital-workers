import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DemoNote } from "@/components/ui/demo-note";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { WorkerSummary } from "@/types";
import { WorkerCard } from "./worker-card";

/** Hidden when there are no workers to feature (always the case in production for now). */
export function FeaturedWorkers({ workers }: { workers: readonly WorkerSummary[] }) {
  if (workers.length === 0) return null;
  const t = HOME_TEXT.featured;

  return (
    <section aria-labelledby="featured-title" className="pb-8 sm:pb-14 lg:pb-20">
      <Container className="flex flex-col gap-3 sm:gap-6">
        <SectionHeading
          id="featured-title"
          title={t.title}
          description={t.description}
          descriptionClassName="max-sm:hidden"
          size="md"
          className="max-sm:flex-row max-sm:items-end max-sm:justify-between"
          action={
            <>
              <Link
                href={ROUTES.browse}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-control text-small font-bold text-green hover:text-green-hover sm:hidden"
              >
                {t.viewAllShort}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <ButtonLink
                href={ROUTES.browse}
                variant="outline"
                size="md"
                className="rounded-full max-sm:hidden"
                trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
              >
                {t.viewAll}
              </ButtonLink>
            </>
          }
        />
        {workers.some((w) => w.isDemo) && <DemoNote />}
        {/*
         * Phones: one card at a time in a row that scrolls sideways (the next
         * card peeks in), as in the approved design. From sm up: a grid.
         */}
        <ul className="relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-3 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:p-0 lg:grid-cols-4 lg:gap-5 xl:grid-cols-5 [&::-webkit-scrollbar]:hidden">
          {workers.map((w, i) => (
            <li
              key={w.id}
              // The fifth card shows only where the grid has five columns (and in the phone row).
              className={cn("grid w-[93%] shrink-0 snap-start sm:w-auto", i >= 4 && "sm:max-xl:hidden")}
            >
              <WorkerCard worker={w} layout="row" compact />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
