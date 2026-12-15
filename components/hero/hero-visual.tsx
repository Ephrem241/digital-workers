import Image from "next/image";
import { HERO_PHOTO, HOME_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/*
 * Large screens: the photo fills the right half of the hero, edge to edge,
 * with a curved left edge traced by a green line (HeroVisual). Small screens:
 * the photo sits in the top-right corner behind the headline (HeroMobilePhoto).
 * Both use HERO_PHOTO (a licensed stock photo, never a listed worker);
 * without one, a plain navy panel takes its place.
 *
 * Images are served unoptimised (next.config.ts), so both components request
 * the same URL and the browser downloads the photo once. Only one is visible
 * at a time, so both may be `priority`.
 */

/*
 * The photo's left edge is a soft S-shaped wave (an SVG clip path in
 * objectBoundingBox units, so it scales with the panel), and a green band
 * sweeps along its lower half, as in the approved desktop design.
 */
const WAVE_ID = "hero-photo-wave";
// Left edge, top to bottom, in 0..1 units of the panel.
const WAVE_EDGE = "M0.2,0 C0.1,0.2 -0.02,0.38 0.02,0.58 C0.06,0.78 0.24,0.94 0.46,1";

export function HeroVisual() {
  return (
    <div className="hidden lg:absolute lg:inset-y-0 lg:right-0 lg:block lg:w-[46%] xl:w-[55%]">
      <svg aria-hidden="true" focusable="false" className="absolute size-0">
        <defs>
          <clipPath id={WAVE_ID} clipPathUnits="objectBoundingBox">
            <path d={`${WAVE_EDGE} L1,1 L1,0 Z`} />
          </clipPath>
        </defs>
      </svg>

      <figure className="absolute inset-0 overflow-hidden bg-navy" style={{ clipPath: `url(#${WAVE_ID})` }}>
        {HERO_PHOTO && (
          <Image
            src={HERO_PHOTO.src}
            alt={HERO_PHOTO.alt}
            fill
            priority
            sizes="(min-width: 1280px) 55vw, (min-width: 1024px) 46vw, 100vw"
            className="object-cover object-[62%_center]"
          />
        )}
        {/* Darkens the bottom so the white tagline keeps its contrast. */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-navy/80 to-transparent"
        />
        <figcaption className="absolute right-6 bottom-6 left-6 flex flex-col items-end gap-1 text-right sm:right-10 sm:bottom-10 lg:right-12 lg:bottom-14">
          <span className="max-w-[16ch] -rotate-6 text-h3 font-extrabold text-white italic lg:text-[2rem] lg:leading-tight">
            {HOME_TEXT.hero.panelTagline}
          </span>
          <svg
            viewBox="0 0 200 16"
            aria-hidden="true"
            focusable="false"
            className="h-3 w-40 -rotate-6 text-accent lg:w-52"
          >
            <path d="M3 12C60 4 130 2 197 5" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
          </svg>
          {HERO_PHOTO && <span className="sr-only">{HERO_PHOTO.credit}</span>}
        </figcaption>
      </figure>

      {/* Green sweep along the lower part of the wave. Decorative. */}
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        <path
          d="M0.03,0.45 C0.01,0.6 0.06,0.78 0.24,0.92 C0.3,0.96 0.38,0.99 0.46,1"
          fill="none"
          stroke="currentColor"
          strokeWidth="14"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          className="text-green"
        />
        <path
          d="M0.07,0.62 C0.12,0.78 0.26,0.9 0.42,0.97"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          className="text-green-bright"
        />
      </svg>
    </div>
  );
}

/**
 * Mobile and tablet hero photo, hidden from lg up. The caller positions it in
 * the top-right corner behind the headline; its left and bottom edges fade
 * into the white hero so the text over it stays readable.
 */
export function HeroMobilePhoto({ className }: { className?: string }) {
  return (
    <figure className={cn("overflow-hidden rounded-bl-[3rem] bg-green-50", className)}>
      {HERO_PHOTO && (
        <>
          <Image
            src={HERO_PHOTO.src}
            alt={HERO_PHOTO.alt}
            fill
            priority
            sizes="(min-width: 1024px) 1px, 55vw"
            // Keeps both faces (the baby and the woman) in the crop.
            className="object-cover object-[64%_center]"
          />
          <figcaption className="sr-only">{HERO_PHOTO.credit}</figcaption>
        </>
      )}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-3/5 bg-linear-to-r from-surface via-surface/85 to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-surface via-surface/70 to-transparent"
      />
      {/* Green sweep on the bottom-right edge, as in the approved design. */}
      <div
        aria-hidden="true"
        className="absolute -right-10 -bottom-10 size-24 rounded-full border-[10px] border-green/80 border-t-transparent border-l-transparent"
      />
    </figure>
  );
}
