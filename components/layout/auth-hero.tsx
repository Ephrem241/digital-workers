import Image from "next/image";
import type { ReactNode } from "react";
import { Clock, Heart, Lock, Settings, type LucideIcon } from "lucide-react";
import { Container } from "@/components/ui/container";
import { Swoosh } from "@/components/ui/swoosh";
import type { AuthMode } from "@/lib/auth";
import { AUTH_PHOTO, AUTH_TEXT } from "@/lib/constants";

const BENEFIT_ICONS: Record<(typeof AUTH_TEXT.panel.benefits)[number]["icon"], LucideIcon> = {
  lock: Lock,
  heart: Heart,
  history: Clock,
  settings: Settings,
};

/**
 * Navy hero band of /login and /signup (spec 0006): the promise and account
 * benefits on the left, the owner-supplied photo (AUTH_PHOTO, never a listed
 * worker) in the middle, and the auth card on the right. On phones the
 * heading comes first, then the card, then the benefits, so the form is
 * never pushed below the fold. The side-by-side
 * layout starts at 1280 px, where there is room for the photo between the
 * text and the card.
 */
export function AuthHero({ mode, card }: { mode: AuthMode; card: ReactNode }) {
  const t = AUTH_TEXT[mode];
  const panel = AUTH_TEXT.panel;
  return (
    <section className="relative isolate overflow-hidden bg-navy text-white">
      {AUTH_PHOTO && (
        <div className="absolute inset-x-0 top-0 -z-10 h-72 sm:h-80 md:left-auto md:h-[30rem] md:w-1/2 xl:inset-y-0 xl:left-[19%] xl:h-auto xl:w-[45%]">
          {/* Decorative: the page's message is in the text beside it. */}
          <Image
            src={AUTH_PHOTO.src}
            alt={AUTH_PHOTO.alt}
            fill
            preload
            sizes="(min-width: 1280px) 45vw, (min-width: 768px) 50vw, 100vw"
            className="object-cover object-[50%_48%] sm:object-[50%_40%] md:object-[50%_22%] xl:object-[50%_18%]"
          />
          {/* Fades the photo into the navy, so white text stays readable
              (white on navy is 15.7:1) and the card sits on navy. */}
          <div className="absolute inset-0 bg-linear-to-t from-navy via-navy/60 to-navy/10 md:hidden" />
          <div className="absolute inset-0 hidden bg-linear-to-r from-navy via-navy/30 via-20% to-transparent to-50% md:block xl:hidden" />
          <div className="absolute inset-x-0 bottom-0 hidden h-1/3 bg-linear-to-t from-navy to-transparent md:block xl:hidden" />
          <div className="absolute inset-0 hidden xl:block xl:bg-linear-to-r xl:from-navy xl:from-2% xl:via-navy/20 xl:via-30% xl:to-transparent xl:to-50%" />
          <div className="absolute inset-0 hidden xl:block xl:bg-linear-to-l xl:from-navy xl:from-2% xl:via-navy/40 xl:via-20% xl:to-transparent xl:to-45%" />
          <div className="absolute inset-x-0 bottom-0 hidden h-1/4 xl:block xl:bg-linear-to-t xl:from-navy xl:to-transparent" />
        </div>
      )}

      {/* Green curved band at the bottom, as in the design. Decorative. */}
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
        className="absolute inset-x-0 bottom-0 -z-10 hidden h-28 w-full xl:block"
      >
        <path d="M0 64 C 320 128 700 118 1000 30 L 1000 58 C 700 138 320 150 0 104 Z" className="fill-green" />
      </svg>

      {/* Phones: photo band on top. 768 to 1279 px: photo in the right half
          beside the heading. Then card and benefits in one column.
          From 1280 px: text, open photo zone, card, as in the design. */}
      <Container>
        <div className="grid gap-8 pt-40 pb-10 sm:pt-48 md:pt-16 xl:min-h-[46rem] xl:max-w-none xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)_minmax(0,33rem)] xl:grid-rows-[auto_1fr] xl:gap-x-10 xl:gap-y-8 xl:py-14">
          <div className="flex max-w-lg flex-col gap-4 md:max-xl:min-h-[24rem] md:max-xl:max-w-[50%] md:max-xl:justify-center xl:col-start-1 xl:row-start-1 xl:pt-4">
            <h1 className="text-display font-extrabold text-white">
              <span className="block">{t.panelTitle}</span>
              <span className="text-green-bright">{t.panelHighlight}</span> {t.panelRest}
            </h1>
            <p className="max-w-md text-body-lg text-white">{t.panelText}</p>
          </div>

          <div className="md:max-xl:mx-auto md:max-xl:w-full md:max-xl:max-w-2xl xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:self-start">{card}</div>

          <div className="flex flex-col gap-10 xl:col-start-1 xl:row-start-2">
            <ul aria-label={panel.benefitsLabel} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-1">
              {panel.benefits.map(({ icon, label }) => {
                const Icon = BENEFIT_ICONS[icon];
                return (
                  <li key={label} className="flex items-center gap-4">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-green-50 xl:size-14">
                      <Icon aria-hidden="true" className="size-icon-lg text-green" />
                    </span>
                    <span className="text-body font-semibold text-white xl:text-h4 xl:font-semibold">{label}</span>
                  </li>
                );
              })}
            </ul>

            <p className="hidden w-fit -rotate-6 font-script text-[2.25rem] leading-tight font-semibold text-white sm:block xl:ms-4">
              <span className="block">{panel.tagline[0]}</span>
              <span className="relative block ps-14">
                {panel.tagline[1]}
                <Swoosh className="absolute -bottom-3 left-20 h-3 w-48 text-accent" />
              </span>
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
