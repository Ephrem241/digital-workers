import Image from "next/image";
import { HERO_PHOTO, HOME_TEXT } from "@/lib/constants";

/*
 * Large screens: the photo fills the right half of the hero, edge to edge,
 * with a curved left edge traced by a green line. Small screens: a rounded
 * photo under the search. Uses HERO_PHOTO (a licensed stock photo, never a
 * listed worker); without one, a plain navy panel takes its place.
 */

// One curve for the photo and the green line behind it.
const curve = "rounded-t-[32px] rounded-b-[32px] lg:rounded-none lg:rounded-l-[48%_60%]";

export function HeroVisual() {
  return (
    <div className="relative mt-10 aspect-[4/3] w-full sm:aspect-[16/10] lg:absolute lg:inset-y-0 lg:right-0 lg:mt-0 lg:aspect-auto lg:w-[42%] xl:w-[50%]">
      {/* Green line along the curve: a slightly larger copy of the shape behind the photo. */}
      <div aria-hidden="true" className={`absolute inset-0 hidden bg-green lg:block lg:-translate-x-2 ${curve}`} />

      <figure className={`absolute inset-0 overflow-hidden bg-navy ${curve}`}>
        {HERO_PHOTO && (
          <Image
            src={HERO_PHOTO.src}
            alt={HERO_PHOTO.alt}
            fill
            priority
            sizes="(min-width: 1024px) 52vw, 100vw"
            className="object-cover object-[62%_center]"
          />
        )}
        {/* Darkens the bottom so the white tagline keeps its contrast. */}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-navy/80 to-transparent" />
        <figcaption className="absolute right-6 bottom-6 left-6 flex flex-col items-end gap-1 text-right sm:right-10 sm:bottom-10 lg:right-12 lg:bottom-14">
          <span className="max-w-[16ch] -rotate-3 text-h3 font-extrabold text-white italic lg:text-[2rem] lg:leading-tight">
            {HOME_TEXT.hero.panelTagline}
          </span>
          <svg viewBox="0 0 200 16" aria-hidden="true" focusable="false" className="h-3 w-40 -rotate-3 text-warning lg:w-52">
            <path d="M3 12C60 4 130 2 197 5" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
          </svg>
          {HERO_PHOTO && <span className="sr-only">{HERO_PHOTO.credit}</span>}
        </figcaption>
      </figure>
    </div>
  );
}
