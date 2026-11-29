import type { ReactNode } from "react";
import { CircleCheck, Play, Search, Smartphone } from "lucide-react";
import { CategoryIcon } from "@/components/categories/category-icon";
import { LogoMark } from "@/components/layout/logo";
import { Container } from "@/components/ui/container";
import { HOME_TEXT } from "@/lib/constants";
import type { Category } from "@/types";

/**
 * Mobile app promotion. The apps are not published, so the store badges are
 * labelled "Coming soon" and are not links. Turn them into links only with
 * the real store URLs.
 */
export function AppPromo({ categories }: { categories: readonly Category[] }) {
  const t = HOME_TEXT.app;
  return (
    <section id="get-the-app" aria-labelledby="app-title" className="scroll-mt-20 py-14 lg:py-20">
      <Container>
        <div className="relative overflow-hidden rounded-2xl bg-navy px-6 py-10 sm:px-10 lg:px-14 lg:py-0">
          <div aria-hidden="true" className="absolute -top-24 -left-24 size-96 rounded-full bg-green/50 blur-3xl" />

          <div className="relative grid items-center gap-10 lg:grid-cols-[280px_minmax(0,1fr)_auto] lg:gap-12">
            <PhonePreview categories={categories} />

            <div className="flex flex-col gap-4 lg:py-12">
              <h2 id="app-title" className="text-h2 text-white">
                {t.title}
              </h2>
              <p className="text-body-lg text-white/85">{t.description}</p>
              <ul className="mt-2 flex flex-wrap gap-3">
                <StoreBadge icon={<Play />} store={t.googlePlay} />
                <StoreBadge icon={<Smartphone />} store={t.appStore} />
              </ul>
            </div>

            <ul className="flex flex-col gap-4 lg:py-12">
              {t.benefits.map((b) => (
                <li key={b} className="flex items-center gap-3 font-semibold text-white">
                  <CircleCheck aria-hidden="true" className="size-6 shrink-0 text-accent" />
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

function StoreBadge({ icon, store }: { icon: ReactNode; store: string }) {
  return (
    <li className="inline-flex min-h-14 items-center gap-3 rounded-control border border-white/30 bg-white/10 px-4 py-2 text-white">
      <span aria-hidden="true" className="[&_svg]:size-6">
        {icon}
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-caption text-white/80">{HOME_TEXT.app.comingSoon}</span>
        <span className="text-body font-bold">{store}</span>
      </span>
    </li>
  );
}

/** A simple drawn preview of the app. Decorative, so hidden from screen readers. */
function PhonePreview({ categories }: { categories: readonly Category[] }) {
  return (
    <div aria-hidden="true" className="hidden justify-center md:flex lg:-mb-10 lg:self-end lg:pt-8">
      <div className="w-56 rotate-[-6deg] rounded-[2.25rem] border-[7px] border-text bg-text shadow-lg">
        <div className="flex h-[400px] flex-col gap-3 overflow-hidden rounded-[1.75rem] bg-background p-4">
          <div className="mx-auto h-1.5 w-14 rounded-full bg-border" />
          <div className="flex items-center gap-2">
            <LogoMark className="size-7" />
            <span className="text-caption font-extrabold text-navy">Digital Workers</span>
          </div>
          <div className="flex h-9 items-center gap-2 rounded-full border border-border bg-surface px-3 text-muted">
            <Search className="size-3.5" />
            <span className="h-1.5 w-20 rounded-full bg-border" />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {categories.slice(0, 4).map((c) => (
              <span
                key={c.slug}
                className="flex aspect-square items-center justify-center rounded-xl bg-green-50 text-green"
              >
                <CategoryIcon slug={c.slug} className="size-4" />
              </span>
            ))}
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-2">
              <span className="size-10 shrink-0 rounded-lg bg-green-100" />
              <span className="flex flex-1 flex-col gap-1.5">
                <span className="h-1.5 w-3/4 rounded-full bg-navy/70" />
                <span className="h-1.5 w-1/2 rounded-full bg-border" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
