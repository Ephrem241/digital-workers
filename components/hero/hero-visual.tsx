import Image from "next/image";
import { CategoryIcon } from "@/components/categories/category-icon";
import { HERO_PHOTO, HOME_TEXT } from "@/lib/constants";
import type { Category } from "@/types";

/**
 * The photograph beside the hero text. Uses HERO_PHOTO when a licensed photo
 * has been configured; otherwise a brand panel built from the categories.
 */
export function HeroVisual({ categories }: { categories: readonly Category[] }) {
  const shape = "relative h-full min-h-[460px] overflow-hidden rounded-[32px] lg:rounded-l-[160px]";

  if (HERO_PHOTO) {
    return (
      <figure className={shape}>
        <Image
          src={HERO_PHOTO.src}
          alt={HERO_PHOTO.alt}
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover"
        />
        <figcaption className="sr-only">{HERO_PHOTO.credit}</figcaption>
      </figure>
    );
  }

  return (
    <div aria-hidden="true" className={`${shape} bg-navy`}>
      {/* Soft brand glow; the only gradient on the page. */}
      <div className="absolute -right-24 -bottom-24 size-96 rounded-full bg-green/40 blur-3xl" />
      <div className="absolute top-10 left-24 size-40 rounded-full bg-accent/20 blur-3xl" />

      <div className="relative flex h-full flex-col justify-between p-10 pl-24 xl:pl-32">
        <ul className="grid grid-cols-3 gap-4 self-end">
          {categories.slice(0, 6).map((c) => (
            <li
              key={c.slug}
              className="flex size-28 flex-col items-center justify-center gap-2 rounded-card bg-white/10 px-2 text-center text-white ring-1 ring-white/15"
            >
              <CategoryIcon slug={c.slug} className="size-8 text-accent" />
              <span className="text-caption font-semibold">{c.name}</span>
            </li>
          ))}
        </ul>
        <p className="max-w-xs text-h3 font-bold text-white">
          {HOME_TEXT.hero.panelTagline}
          <span className="mt-3 block h-1 w-20 rounded-full bg-accent" />
        </p>
      </div>
    </div>
  );
}
