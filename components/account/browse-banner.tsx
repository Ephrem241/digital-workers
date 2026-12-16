import Image from "next/image";
import { ArrowRight, Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { ACCOUNT_TEXT, AUTH_PHOTO, ROUTES } from "@/lib/constants";

/**
 * "Find the Right Professional" banner. The photo is AUTH_PHOTO (supplied by
 * the team, not a listed worker); it is hidden below md.
 */
export function BrowseBanner() {
  const t = ACCOUNT_TEXT.overview.banner;
  return (
    <section
      aria-labelledby="browse-banner-title"
      className="relative flex min-h-56 overflow-hidden rounded-panel bg-linear-to-r from-green-50 via-green-50 to-surface shadow-card ring-1 ring-border/50"
    >
      <div className="relative z-10 flex flex-col justify-center gap-5 p-6 sm:p-8 md:w-3/5 lg:w-1/2">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="mt-1 hidden size-14 shrink-0 items-center justify-center rounded-full bg-green text-white shadow-glow-green sm:flex"
          >
            <Check className="size-8" strokeWidth={3} />
          </span>
          <div className="flex flex-col gap-2">
            <h2 id="browse-banner-title" className="text-h2 leading-tight font-bold text-navy">
              {t.title}
            </h2>
            <p className="text-body text-text">{t.text}</p>
          </div>
        </div>
        <ButtonLink
          href={ROUTES.browse}
          className="self-start sm:ml-18"
          trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
        >
          {t.cta}
        </ButtonLink>
      </div>
      {AUTH_PHOTO && (
        <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-1/2 md:block">
          <Image
            src={AUTH_PHOTO.src}
            alt=""
            fill
            sizes="(min-width: 1280px) 560px, 50vw"
            className="object-cover object-[center_20%]"
          />
          <span className="absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-green-50 to-transparent" />
          <span className="absolute -right-24 -bottom-10 h-[130%] w-40 rotate-12 rounded-[50%] border-l-[18px] border-green" />
        </div>
      )}
    </section>
  );
}
