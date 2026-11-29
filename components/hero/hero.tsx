import { CircleCheck } from "lucide-react";
import { WorkerSearchForm } from "@/components/search/worker-search-form";
import { HOME_TEXT } from "@/lib/constants";
import type { Category } from "@/types";
import { HeroVisual } from "./hero-visual";

export function Hero({ categories }: { categories: readonly Category[] }) {
  const t = HOME_TEXT.hero;
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-surface">
      <div className="mx-auto grid w-full max-w-content items-stretch gap-10 px-4 pt-10 pb-14 md:px-6 md:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-6 lg:py-12 lg:pr-0 lg:pl-10">
        <div className="flex flex-col justify-center gap-6 lg:py-8">
          <h1 id="hero-title" className="text-h1 font-extrabold lg:text-[3.75rem] lg:leading-[1.05]">
            {t.titleStart} <span className="whitespace-nowrap text-green">{t.titleHighlight}</span>
          </h1>
          <p className="max-w-xl text-body-lg text-text">{t.subtitle}</p>

          <WorkerSearchForm className="max-w-2xl" />

          <ul className="flex flex-wrap gap-2">
            {t.trust.map((item) => (
              <li
                key={item}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-small font-medium text-navy"
              >
                <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-green" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="hidden lg:block">
          <HeroVisual categories={categories} />
        </div>
      </div>
    </section>
  );
}
