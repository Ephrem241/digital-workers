import { Check, LockKeyhole, ShieldCheck, Star } from "lucide-react";
import { WorkerSearchForm } from "@/components/search/worker-search-form";
import { HOME_TEXT } from "@/lib/constants";
import { heroTrustItems } from "@/lib/home";
import { HeroMobilePhoto, HeroVisual } from "./hero-visual";

export type HeroProps = {
  /** Real number of verified public workers, or null when unknown. */
  verifiedCount: number | null;
};

/*
 * Below lg the hero follows the approved mobile design: the photo fills the
 * top-right corner behind the headline and subtitle, then a one-row search
 * and a one-row trust strip. From lg up it is the approved desktop layout
 * (photo filling the right half).
 */

// Decorative icons for the trust strip on phones, in item order.
const trustIcons = [ShieldCheck, LockKeyhole, Star] as const;
export function Hero({ verifiedCount }: HeroProps) {
  const t = HOME_TEXT.hero;
  const trust = heroTrustItems(verifiedCount);
  const trustShort = heroTrustItems(verifiedCount, { short: true });

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-surface">
      <div className="mx-auto w-full max-w-content px-4 pt-6 pb-6 md:px-6 md:pt-12 md:pb-12 lg:min-h-[600px] lg:px-10 lg:pt-16 lg:pb-20">
        <div className="relative z-10 flex flex-col gap-4 sm:gap-6 lg:max-w-[54%] xl:max-w-[47%]">
          <div className="relative flex flex-col gap-4 sm:gap-6">
            <HeroMobilePhoto className="absolute -top-6 -right-4 -bottom-10 w-[54%] md:-top-12 md:-right-6 md:w-[46%] lg:hidden" />
            <h1
              id="hero-title"
              className="relative max-w-[64%] text-[clamp(1.875rem,8.6vw,2.5rem)] leading-[1.08] font-extrabold tracking-[-0.03em] text-navy sm:max-w-[60%] sm:text-[3.25rem] lg:max-w-none lg:text-[3.75rem] xl:text-[4rem]"
            >
              {t.titleStart}{" "}
              <span className="relative inline-block whitespace-nowrap pb-2 text-green">
                {t.titleHighlight}
                <Swoosh className="absolute -bottom-1 left-0 h-3 w-full text-green sm:h-4" />
              </span>
            </h1>
            <p className="relative max-w-[58%] text-small text-text sm:max-w-[55%] sm:text-body-lg lg:max-w-lg">
              {t.subtitle}
            </p>
          </div>

          <WorkerSearchForm className="relative w-full sm:mt-2 sm:max-w-xl" />

          <ul
            aria-label={t.trustLabel}
            className="grid grid-cols-3 gap-2 rounded-card bg-green-50 px-3 py-2.5 sm:flex sm:flex-wrap sm:gap-2.5 sm:bg-transparent sm:p-0"
          >
            {trust.map((item, i) => {
              const Icon = trustIcons[i] ?? ShieldCheck;
              return (
                <li
                  key={item}
                  className="flex items-center justify-center gap-1.5 text-left text-caption leading-tight font-semibold text-navy sm:inline-flex sm:rounded-full sm:bg-surface sm:px-3 sm:py-1.5 sm:text-left sm:shadow-md sm:ring-1 sm:ring-border/70"
                >
                  <Icon
                    aria-hidden="true"
                    className="size-4 shrink-0 fill-green/15 text-green sm:hidden"
                    strokeWidth={2.5}
                  />
                  <span
                    aria-hidden="true"
                    className="hidden size-4 shrink-0 items-center justify-center rounded-full bg-green sm:inline-flex"
                  >
                    <Check className="size-3 text-white" strokeWidth={3} />
                  </span>
                  <span className="sm:hidden">{trustShort[i]}</span>
                  <span className="hidden sm:inline">{item}</span>
                </li>
              );
            })}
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
      <path d="M3 13C70 5 170 2 297 6" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
