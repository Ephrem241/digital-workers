import { Check } from "lucide-react";
import { WorkerSearchForm } from "@/components/search/worker-search-form";
import { HOME_TEXT } from "@/lib/constants";
import { heroTrustItems } from "@/lib/home";
import { HeroVisual } from "./hero-visual";

export type HeroProps = {
  /** Real number of verified public workers, or null when unknown. */
  verifiedCount: number | null;
};

export function Hero({ verifiedCount }: HeroProps) {
  const t = HOME_TEXT.hero;
  const trust = heroTrustItems(verifiedCount);

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-surface">
      <div className="mx-auto w-full max-w-content px-4 pt-8 pb-12 md:px-6 md:pt-12 lg:min-h-[600px] lg:px-10 lg:pt-16 lg:pb-20">
        <div className="relative z-10 flex flex-col gap-6 lg:max-w-[54%] xl:max-w-[47%]">
          <h1
            id="hero-title"
            className="text-[2.5rem] leading-[1.05] font-extrabold tracking-[-0.03em] text-navy sm:text-[3.25rem] lg:text-[3.75rem] xl:text-[4rem]"
          >
            {t.titleStart}{" "}
            <span className="relative inline-block whitespace-nowrap pb-2 text-green">
              {t.titleHighlight}
              <Swoosh className="absolute -bottom-1 left-0 h-3 w-full text-green sm:h-4" />
            </span>
          </h1>
          <p className="max-w-lg text-body-lg text-text">{t.subtitle}</p>

          <WorkerSearchForm className="mt-2 w-full max-w-xl" />

          <ul aria-label={t.trustLabel} className="flex flex-wrap gap-2.5">
            {trust.map((item) => (
              <li
                key={item}
                className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-caption font-semibold text-navy shadow-md ring-1 ring-border/70"
              >
                <span aria-hidden="true" className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-green">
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
