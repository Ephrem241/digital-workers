import Image from "next/image";
import { Swoosh } from "@/components/ui/swoosh";
import { BROWSE_TEXT, HERO_PHOTO } from "@/lib/constants";

/**
 * Top of /browse: headline on a light green fade, with the licensed stock
 * photo (never a listed worker) fading in on the right from lg up. The
 * photo and its hand-written tagline are decorative: the h1 says the same.
 */
export function BrowseBanner() {
  const t = BROWSE_TEXT.banner;
  return (
    <section
      aria-labelledby="browse-title"
      className="relative isolate overflow-hidden rounded-panel border border-green-100 bg-linear-to-r from-green-50 via-green-50/70 to-surface"
    >
      <div className="relative z-10 flex flex-col gap-2 px-5 py-7 sm:px-8 lg:max-w-[66%] lg:py-10 lg:pl-10">
        <h1 id="browse-title" className="flex flex-col text-h1 font-extrabold text-navy">
          {t.title}
          <span className="text-green">{t.subtitle}</span>
        </h1>
        <p className="mt-1 text-body-lg text-text">{t.text}</p>
      </div>

      {HERO_PHOTO && (
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 hidden w-[44%] mask-l-from-55% mask-l-to-100% lg:block"
        >
          <Image
            src={HERO_PHOTO.src}
            alt=""
            fill
            priority
            sizes="(min-width: 1280px) 590px, 46vw"
            className="object-cover object-[60%_35%]"
          />
          {/* Darkens the bottom right so the white tagline keeps its contrast. */}
          <div className="absolute inset-0 bg-linear-to-tl from-navy/75 via-navy/20 to-transparent" />
          <div className="absolute right-8 bottom-6 flex flex-col items-end gap-1 text-right">
            <span className="max-w-[14ch] -rotate-6 text-h3 leading-tight font-extrabold text-white italic">
              {t.tagline}
            </span>
            <Swoosh className="h-3 w-40 -rotate-6 text-accent" />
          </div>
        </div>
      )}
    </section>
  );
}
