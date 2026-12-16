import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { IconCircle } from "@/components/ui/icon-circle";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** A white overview card: icon, h2 title, a "View All →" link and its content. */
export function DashboardSection({
  id,
  icon,
  title,
  href,
  linkLabel = ACCOUNT_TEXT.overview.viewAll,
  children,
  className,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  href: string;
  linkLabel?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn("flex min-w-0 flex-col gap-3 rounded-card bg-surface p-4 shadow-card ring-1 ring-border/60 sm:p-5", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="flex items-center gap-2.5 text-h4 font-bold text-navy">
          <span aria-hidden="true" className="text-green [&_svg]:size-6">
            {icon}
          </span>
          {title}
        </h2>
        <Link
          href={href}
          className="relative inline-flex items-center gap-1.5 text-small font-semibold text-green before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:underline"
        >
          {linkLabel}
          <span className="sr-only">: {title}</span>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {children}
    </section>
  );
}

/** Empty state inside an overview card. */
export function SectionEmpty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="flex flex-col items-start gap-3 py-4">
      <IconCircle tone="navy">{icon}</IconCircle>
      <div className="flex flex-col gap-1">
        <p className="font-bold text-navy">{title}</p>
        <p className="text-small text-text">{text}</p>
      </div>
      <ButtonLink
        href={ROUTES.browse}
        variant="outline"
        size="sm"
        trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
      >
        {ACCOUNT_TEXT.overview.banner.cta}
      </ButtonLink>
    </div>
  );
}

/** Grey rows while an overview card streams in. */
export function SectionSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex animate-pulse flex-col gap-3 motion-reduce:animate-none", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 rounded-xl bg-surface-muted" />
      ))}
    </div>
  );
}
