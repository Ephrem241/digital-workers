import { Check } from "lucide-react";
import { WorkerSearchForm } from "@/components/search/worker-search-form";
import { HOME_TEXT } from "@/lib/constants";
import { heroTrustItems } from "@/lib/home";
import { HeroMobilePhoto, HeroVisual } from "./hero-visual";

export type HeroProps = {
  /** Real number of verified public workers, or null when unknown. */
  verifiedCount: number | null;
};

/*
 * Below lg the hero is its own layout: headline, then the subtitle beside a
 * curved photo, then a full-width search and a compact trust strip. From lg
 * up it is the approved desktop layout (photo filling the right half).
 */
export function Hero({ verifiedCount }: HeroProps) {
  const t = HOME_TEXT.hero;
  const trust = heroTrustItems(verifiedCount);

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-surface">
      <div className="mx-auto w-full max-w-content px-4 pt-6 pb-8 md:px-6 md:pt-12 md:pb-12 lg:min-h-[600px] lg:px-10 lg:pt-16 lg:pb-20">
        <div className="relative z-10 flex flex-col gap-5 sm:gap-6 lg:max-w-[54%] xl:max-w-[47%]">
          <h1
            id="hero-title"
            className="text-[clamp(2rem,10.5vw,2.5rem)] leading-[1.05] font-extrabold tracking-[-0.03em] text-navy sm:text-[3.25rem] lg:text-[3.75rem] xl:text-[4rem]"
          >
            {t.titleStart}{" "}
            <span className="relative inline-block whitespace-nowrap pb-2 text-green">
              {t.titleHighlight}
              <Swoosh className="absolute -bottom-1 left-0 h-3 w-full text-green sm:h-4" />
            </span>
          </h1>

          {/* Mobile and tablet: subtitle and photo side by side. Desktop: subtitle only. */}
          <div className="grid grid-cols-[minmax(0,1fr)_44%] items-center gap-4 lg:block">
            <p className="max-w-lg text-body text-text sm:text-body-lg">{t.subtitle}</p>
            <HeroMobilePhoto className="-mr-4 md:-mr-6 lg:hidden" />
          </div>

          <WorkerSearchForm className="w-full sm:mt-2 sm:max-w-xl" />

          <ul
            aria-label={t.trustLabel}
            className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-card bg-green-50 p-3.5 sm:flex sm:flex-wrap sm:gap-2.5 sm:bg-transparent sm:p-0"
          >
            {trust.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-caption font-semibold text-navy sm:inline-flex sm:items-center sm:rounded-full sm:bg-surface sm:px-3 sm:py-1.5 sm:shadow-md sm:ring-1 sm:ring-border/70"
              >
                <span
                  aria-hidden="true"
                  className="mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-green sm:mt-0"
                >
                  <Check className="size-3 text-white" strokeWidth={3} />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <HeroVisual />
      </div>
    </section>
  );
}

/** Brush-stroke underline under "Near You.". Decorative. */
function Swoosh({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true" focusable="false" className={className}>
      <path
        d="M3 13C70 5 170 2 297 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
