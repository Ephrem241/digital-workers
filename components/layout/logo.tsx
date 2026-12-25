import Image from "next/image";
import Link from "next/link";
import { SITE, UI_TEXT } from "@/lib/constants";
import { wordmark, type PublicSettings } from "@/lib/public-settings";
import { cn } from "@/lib/utils";

/**
 * Interim logo: a people-inspired mark drawn in brand colours plus the
 * wordmark. Replace the <svg> with the official asset when it is supplied
 * (DESIGN_SYSTEM.md section 2).
 */
export function LogoMark({
  theme = "light",
  className,
}: {
  theme?: "light" | "dark";
  className?: string;
}) {
  // On navy backgrounds the navy figure becomes white and the tick navy.
  const figure = theme === "light" ? "fill-navy" : "fill-white";
  const tick = theme === "light" ? "stroke-white" : "stroke-navy";
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
      className={cn("size-10 shrink-0", className)}
    >
      <circle cx="12" cy="13" r="5.5" className="fill-green" />
      <circle cx="24" cy="9" r="6" className={figure} />
      <circle cx="36" cy="13" r="5.5" className="fill-green-bright" />
      <path d="M3 30c0-6 4.5-10 9-10s7 2 8 4l-3 14C9 37 3 34 3 30Z" className="fill-green" />
      <path d="M45 30c0-6-4.5-10-9-10s-7 2-8 4l3 14c8-1 14-4 14-8Z" className="fill-green-bright" />
      <path d="M14 26c0-6 4.5-10 10-10s10 4 10 10v8c0 6-4.5 10-10 10s-10-4-10-10v-8Z" className={figure} />
      <path
        d="m19 30 3.5 3.5L29.5 26"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={tick}
      />
    </svg>
  );
}

export type LogoProps = {
  /** "light" for light backgrounds, "dark" for navy backgrounds. */
  theme?: "light" | "dark";
  variant?: "full" | "icon";
  /** "md" for headers; "lg" for brand panels and banners. */
  size?: "md" | "lg";
  /** Wrap in a link to the home page. */
  href?: string;
  className?: string;
  /** The saved name and images (see SiteLogo). Without it, the built-in ones. */
  brand?: Pick<PublicSettings, "name" | "logoKey" | "logoDarkKey">;
};

export function Logo({ theme = "light", variant = "full", size = "md", href, className, brand }: LogoProps) {
  const lg = size === "lg";
  const name = brand?.name ?? SITE.name;
  const [first, rest] = wordmark(name);
  // A light logo could vanish on navy, so each background needs its own image.
  const imageKey = theme === "light" ? brand?.logoKey : brand?.logoDarkKey;
  const content = imageKey && variant === "full" ? (
    <Image
      src={imageKey}
      alt={href ? "" : name}
      width={256}
      height={64}
      className={cn("w-auto object-contain object-left", lg ? "h-16 max-w-50" : "h-10 max-w-44", className)}
    />
  ) : (
    <span className={cn("inline-flex items-center", lg ? "gap-3.5" : "gap-2.5", className)}>
      <LogoMark theme={theme} className={cn(lg && "size-16")} />
      {variant === "full" ? (
        <span
          className={cn(
            "flex flex-col leading-none font-extrabold tracking-tight",
            lg ? "text-h2" : "text-lg",
            theme === "light" ? "text-navy" : "text-white",
          )}
        >
          <span>{first}</span>
          {rest && <span>{rest}</span>}
        </span>
      ) : (
        <span className="sr-only">{name}</span>
      )}
    </span>
  );

  if (!href) return content;
  return (
    <Link
      href={href}
      aria-label={UI_TEXT.logoHomeLabel(name)}
      className="inline-flex min-h-11 items-center rounded-control"
    >
      {content}
    </Link>
  );
}
