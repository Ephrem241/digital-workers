import Image from "next/image";
import { Swoosh } from "@/components/ui/swoosh";
import { SkylinePlaceholder } from "@/components/ui/skyline-placeholder";
import { BRAND_TEXT, HERO_PHOTO, HOME_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

/**
 * Tall navy brand panel: logo, the hero promise, a skyline and the hero
 * photo with a green curved edge. Used on the design system board; auth
 * pages may adopt it later. The photo is the licensed hero stock photo
 * (HERO_PHOTO), never a listed worker.
 */
export function BrandPanel({
  sideways = false,
  className,
}: {
  /** From md to xl, put the photo beside the text instead of below it. */
  sideways?: boolean;
  className?: string;
}) {
  const t = HOME_TEXT.hero;
  return (
    <section
      aria-label={BRAND_TEXT.promise}
      className={cn(
        "relative flex flex-col overflow-hidden rounded-panel",
        sideways && "md:max-xl:flex-row",
        " bg-linear-to-b from-navy via-navy to-green-hover text-white shadow-glow-navy",
        className,
      )}
    >
      <div className={cn("flex flex-col gap-8 px-7 pt-8 pb-6", sideways && "md:max-xl:flex-1 md:max-xl:pb-8")}>
        <Logo theme="dark" size="lg" />
        <div className="flex flex-col gap-4">
          <p className="text-h2 leading-[1.1] font-extrabold text-white">
            {t.titleStart}{" "}
            <span className="relative inline-block text-green-bright">
              {t.titleHighlight}
              <Swoosh className="absolute -bottom-2.5 left-0 h-3 w-[115%] text-green-bright" />
            </span>
          </p>
          <p className="text-h4 font-semibold text-white">{BRAND_TEXT.promise}</p>
        </div>
        <SkylinePlaceholder className="min-h-20" />
      </div>

      {HERO_PHOTO && (
        <div
          className={cn(
            "relative mt-auto aspect-[4/3.4] w-full",
            sideways && "md:max-xl:mt-0 md:max-xl:aspect-auto md:max-xl:w-2/5",
          )}
        >
          <Image
            src={HERO_PHOTO.src}
            alt={HERO_PHOTO.alt}
            fill
            loading="eager"
            sizes={sideways ? "(min-width: 1280px) 300px, (min-width: 768px) 40vw, 100vw" : "(min-width: 768px) 300px, 100vw"}
            className="object-cover object-[30%_20%]"
          />
          {/* Green curved edge at the bottom, as on the board. Decorative. */}
          <svg
            viewBox="0 0 300 60"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
            className="absolute inset-x-0 -bottom-px h-12 w-full"
          >
            <path d="M0 18 C90 60 210 58 300 8 V60 H0 Z" className="fill-green" />
            <path d="M0 34 C100 66 220 60 300 30 V60 H0 Z" className="fill-surface" />
          </svg>
        </div>
      )}
    </section>
  );
}
