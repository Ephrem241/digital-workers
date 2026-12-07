import { ArrowRight } from "lucide-react";
import { DemoNote } from "@/components/ui/demo-note";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT, ROUTES } from "@/lib/constants";
import type { WorkerSummary } from "@/types";
import { WorkerCard } from "./worker-card";

/** Hidden when there are no workers to feature (always the case in production for now). */
export function FeaturedWorkers({ workers }: { workers: readonly WorkerSummary[] }) {
  if (workers.length === 0) return null;
  const t = HOME_TEXT.featured;

  return (
    <section aria-labelledby="featured-title" className="pb-12 sm:pb-14 lg:pb-20">
      <Container className="flex flex-col gap-5 sm:gap-6">
        <SectionHeading
          id="featured-title"
          title={t.title}
          description={t.description}
          size="md"
          action={
            <div className="hidden sm:block">
              <ButtonLink
                href={ROUTES.browse}
                variant="outline"
                size="md"
                className="rounded-full"
                trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
              >
                {t.viewAll}
              </ButtonLink>
            </div>
          }
        />
        {workers.some((w) => w.isDemo) && <DemoNote />}
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4 lg:gap-5">
          {workers.map((w) => (
            <li key={w.id} className="grid">
              <WorkerCard worker={w} layout="row" />
            </li>
          ))}
        </ul>
        {/* Phones: the "view all" action comes after the list, full width. */}
        <ButtonLink
          href={ROUTES.browse}
          variant="outline"
          size="lg"
          fullWidth
          className="sm:hidden"
          trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
        >
          {t.viewAll}
        </ButtonLink>
      </Container>
    </section>
  );
}
