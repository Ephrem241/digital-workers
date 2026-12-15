import { SkylinePlaceholder } from "@/components/ui/skyline-placeholder";
import { StoreBadge } from "@/components/ui/store-badge";
import { BRAND_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

/** Navy-to-green brand strip: logo, the partner line, and the app badges (coming soon). */
export function BrandBanner({ className }: { className?: string }) {
  return (
    <section
      aria-label={BRAND_TEXT.partner}
      className={cn(
        "relative overflow-hidden rounded-panel bg-linear-to-r from-navy via-navy to-green-hover px-6 py-6 text-white shadow-glow-navy sm:px-10 lg:py-5",
        className,
      )}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:gap-10">
        <Logo theme="dark" size="lg" className="shrink-0" />
        <p className="text-h4 font-semibold text-white lg:max-w-md">{BRAND_TEXT.partner}</p>
        <span aria-hidden="true" className="hidden h-16 w-px shrink-0 bg-white/30 lg:block" />
        <div className="flex flex-col gap-2.5">
          <p className="text-body font-semibold text-white">{BRAND_TEXT.downloadApp}</p>
          <ul className="flex flex-wrap gap-3">
            <li>
              <StoreBadge store="googlePlay" />
            </li>
            <li>
              <StoreBadge store="appStore" />
            </li>
          </ul>
        </div>
        <SkylinePlaceholder className="min-h-16 lg:ml-auto lg:min-w-56" />
      </div>
    </section>
  );
}
