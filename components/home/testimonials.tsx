import { Quote } from "lucide-react";
import { Container } from "@/components/ui/container";
import { DemoNote } from "@/components/ui/demo-note";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT } from "@/lib/constants";
import type { Testimonial } from "@/types";

/** Hidden when there are no testimonials (production, until real ones exist). */
export function Testimonials({ items }: { items: readonly Testimonial[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="testimonials-title" className="pb-14 lg:pb-20">
      <Container className="flex flex-col gap-8">
        <div className="flex flex-col items-center gap-4">
          <SectionHeading id="testimonials-title" title={HOME_TEXT.testimonials.title} align="center" />
          {items.some((t) => t.isDemo) && <DemoNote />}
        </div>
        <ul className="grid gap-4 md:grid-cols-3 lg:gap-6">
          {items.map((t) => (
            <li key={t.id} className="grid">
              <figure className="flex flex-col gap-4 rounded-card border border-border bg-surface p-6 shadow-sm">
                <Quote aria-hidden="true" className="size-7 text-accent" />
                <blockquote className="text-body text-text">
                  <p>{t.quote}</p>
                </blockquote>
                <figcaption className="mt-auto text-small font-semibold text-navy">
                  {t.author}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
