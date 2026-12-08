import type { ReactNode } from "react";
import { Apple, Check, MapPin, Play, Search, ShieldCheck } from "lucide-react";
import { CategoryIcon } from "@/components/categories/category-icon";
import { LogoMark } from "@/components/layout/logo";
import { Container } from "@/components/ui/container";
import { HOME_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Category } from "@/types";

/**
 * Mobile app promotion. The apps are not published, so the store badges are
 * labelled "Coming soon" and are not links. Turn them into links only with
 * the real store URLs.
 */
export function AppPromo({ categories }: { categories: readonly Category[] }) {
  const t = HOME_TEXT.app;
  return (
    <section
      id="get-the-app"
      aria-labelledby="app-title"
      className="scroll-mt-20 pt-2 pb-10 sm:pt-6 sm:pb-12 lg:pt-10 lg:pb-16"
    >
      <Container>
        {/* Phones: the darker navy-to-green card of the approved mobile design. */}
        <div className="relative overflow-hidden rounded-card bg-linear-to-r from-green to-green-hover px-4 pt-5 pb-4 max-sm:bg-linear-to-br max-sm:from-navy max-sm:to-green-hover sm:rounded-2xl sm:px-10 sm:py-10 lg:overflow-visible lg:px-12 lg:py-0">
          <Wave />
          {/*
           * Phones & small tablets (< md): two-column grid (drawn phones | title and text)
           * with the store badges across both columns below. From md up: full-size previews.
           */}
          <div className="relative grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 md:grid-cols-1 md:gap-8 lg:grid-cols-[300px_minmax(0,1fr)_auto] lg:gap-10">
            <SmallPhonePreviews categories={categories} />
            <PhonePreviews categories={categories} />

            <div className="max-md:contents md:flex md:flex-col md:gap-3 lg:py-10">
              <h2
                id="app-title"
                className="self-end text-h4 leading-tight font-extrabold text-white md:self-auto md:text-h3 lg:text-[2rem]"
              >
                {t.title}
              </h2>
              <p className="max-w-md self-start text-small text-white md:self-auto md:text-body-lg">{t.description}</p>
              <ul
                aria-label={t.storesLabel}
                className="col-span-2 mt-2 grid grid-cols-2 gap-2 max-[359px]:grid-cols-1 sm:flex sm:flex-wrap sm:gap-3 md:mt-3"
              >
                <StoreBadge icon={<Play className="fill-current" />} store={t.googlePlay} />
                <StoreBadge icon={<Apple />} store={t.appStore} />
              </ul>
            </div>

            <ul
              aria-label={t.benefitsLabel}
              className="hidden flex-wrap gap-x-4 gap-y-2 md:flex md:flex-col md:flex-nowrap md:gap-4 lg:py-10 lg:pr-4"
            >
              {t.benefits.map((b) => (
                <li
                  key={b}
                  className="flex items-center gap-2 text-small font-semibold text-white sm:gap-3 sm:text-body-lg"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-white sm:size-6"
                  >
                    <Check className="size-3.5 text-green sm:size-4" strokeWidth={3} />
                  </span>
                  {b}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  );
}

/** Not a link: the apps are not published yet. */
function StoreBadge({ icon, store }: { icon: ReactNode; store: string }) {
  return (
    <li className="inline-flex min-h-12 min-w-0 items-center gap-2 rounded-control bg-text px-2.5 py-2 text-white ring-1 ring-white/25 sm:min-h-14 sm:gap-3 sm:px-4">
      <span aria-hidden="true" className="[&_svg]:size-5 sm:[&_svg]:size-7">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-caption text-white/85">{HOME_TEXT.app.comingSoon}</span>
        <span className="text-small font-bold whitespace-nowrap sm:text-body-lg">{store}</span>
      </span>
    </li>
  );
}

/** White sweep in the bottom-right corner, as in the brand design. Decorative. */
function Wave() {
  return (
    <svg
      viewBox="0 0 400 120"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute right-0 bottom-0 h-24 w-2/3 text-white lg:h-28 lg:w-1/2"
    >
      <path d="M0 120C150 110 300 80 400 0V120Z" className="fill-current opacity-10" />
      <path d="M90 118C220 104 330 70 398 18" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

/** Two drawn phones previewing the app. Decorative, so hidden from screen readers. */
function PhonePreviews({ categories }: { categories: readonly Category[] }) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto hidden h-[300px] w-[300px] md:block lg:-mt-12 lg:mb-0 lg:h-[330px]"
    >
      <PhonePair categories={categories} />
    </div>
  );
}

/** Phones and small tablets: the same drawing at 40% scale, beside the title. Decorative. */
function SmallPhonePreviews({ categories }: { categories: readonly Category[] }) {
  return (
    <div aria-hidden="true" className="relative row-span-2 h-[132px] w-[120px] md:hidden">
      <div className="absolute top-0 left-0 h-[330px] w-[300px] origin-top-left scale-[0.4]">
        <PhonePair categories={categories} />
      </div>
    </div>
  );
}

function PhonePair({ categories }: { categories: readonly Category[] }) {
  return (
    <>
      <Phone className="absolute top-0 left-0 -rotate-[10deg]">
        <div className="flex items-center gap-1.5">
          <LogoMark className="size-6" />
          <span className="text-[0.625rem] leading-none font-extrabold text-navy">
            Digital
            <br />
            Workers
          </span>
        </div>
        <div className="flex h-6 items-center gap-1.5 rounded-full border border-border bg-surface px-2 text-muted">
          <Search className="size-3" />
          <span className="h-1 w-14 rounded-full bg-border" />
        </div>
        <div className="grid grid-cols-4 gap-1">
          {categories.slice(0, 4).map((c) => (
            <span
              key={c.slug}
              className="flex aspect-square items-center justify-center rounded-md bg-green-50 text-green"
            >
              <CategoryIcon slug={c.slug} className="size-3.5" />
            </span>
          ))}
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-2 rounded-lg border border-border bg-surface p-1.5">
            <span className="size-7 shrink-0 rounded-md bg-green-100" />
            <span className="flex flex-1 flex-col gap-1">
              <span className="h-1 w-3/4 rounded-full bg-navy/70" />
              <span className="h-1 w-1/2 rounded-full bg-border" />
            </span>
          </div>
        ))}
      </Phone>

      <Phone className="absolute top-10 right-0 rotate-[6deg]">
        <div className="h-20 rounded-lg bg-green-100" />
        <div className="flex items-center justify-between">
          <span className="h-1.5 w-16 rounded-full bg-navy/80" />
          <span className="inline-flex items-center gap-0.5 rounded-full bg-green-100 px-1.5 py-0.5 text-[0.5rem] font-bold text-green-700">
            <ShieldCheck className="size-2.5" />
            Verified
          </span>
        </div>
        <span className="flex items-center gap-1 text-muted">
          <MapPin className="size-2.5 text-green" />
          <span className="h-1 w-12 rounded-full bg-border" />
        </span>
        <span className="h-1 w-full rounded-full bg-border" />
        <span className="h-1 w-5/6 rounded-full bg-border" />
        <span className="mt-auto h-6 rounded-md bg-green" />
      </Phone>
    </>
  );
}

function Phone({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("w-[150px] rounded-[1.75rem] border-[5px] border-text bg-text shadow-lg", className)}>
      <div className="flex h-[280px] flex-col gap-2 overflow-hidden rounded-[1.35rem] bg-background p-2.5">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />
        {children}
      </div>
    </div>
  );
}
