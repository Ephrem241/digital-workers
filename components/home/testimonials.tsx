import Image from "next/image";
import { Star } from "lucide-react";
import { Container } from "@/components/ui/container";
import { DemoNote } from "@/components/ui/demo-note";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT } from "@/lib/constants";
import { starRating } from "@/lib/home";
import { initials } from "@/lib/worker-profile";
import type { Testimonial } from "@/types";

/** Hidden when there are no testimonials (production, until real ones exist). */
export function Testimonials({ items }: { items: readonly Testimonial[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="testimonials-title" className="pb-10 sm:pb-14 lg:pb-20">
      <Container className="flex flex-col gap-4 sm:gap-6">
        <div className="flex flex-col items-center gap-3">
          <SectionHeading id="testimonials-title" title={HOME_TEXT.testimonials.title} align="center" size="md" rules />
          {items.some((t) => t.isDemo) && <DemoNote />}
        </div>
        {/* Phones: cards in one row that scrolls sideways. From lg up: three columns. */}
        <ul className="relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] md:-mx-6 md:scroll-px-6 md:px-6 lg:mx-0 lg:grid lg:snap-none lg:grid-cols-3 lg:gap-6 lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden">
          {items.map((t) => (
            <li key={t.id} className="grid w-[92%] max-w-sm shrink-0 snap-start lg:w-auto lg:max-w-none">
              <TestimonialCard item={t} />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

function TestimonialCard({ item }: { item: Testimonial }) {
  const rating = starRating(item.rating);
  return (
    <figure className="flex gap-3 rounded-card bg-surface p-4 shadow-md ring-1 ring-border/60 sm:gap-4 sm:p-5">
      {item.photoUrl ? (
        <Image
          src={item.photoUrl}
          alt=""
          width={64}
          height={64}
          className="size-16 shrink-0 self-center rounded-full object-cover sm:size-16"
        />
      ) : (
        <span
          aria-hidden="true"
          className="inline-flex size-16 shrink-0 items-center justify-center self-center rounded-full bg-green-50 text-h4 font-extrabold text-green"
        >
          {initials(item.author)}
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <blockquote className="text-small text-text">
          <p>“{item.quote}”</p>
        </blockquote>
        <figcaption className="mt-auto flex flex-wrap items-center justify-between gap-2">
          <span className="text-small font-bold text-navy">— {item.author}</span>
          {rating !== null && <Stars rating={rating} />}
        </figcaption>
      </div>
    </figure>
  );
}

/** Stars are decorative; the text label carries the rating. */
function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      <span className="sr-only">{HOME_TEXT.testimonials.rating(rating)}</span>
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          aria-hidden="true"
          className={i < rating ? "size-4 fill-warning text-warning" : "size-4 text-border"}
        />
      ))}
    </span>
  );
}
