import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type FeatureCardProps = {
  /** Large decorative icon (for example ShieldCheck). */
  icon: ReactNode;
  title: string;
  description: string;
  /** Optional link under the text. */
  link?: { href: string; label: string };
  /** Heading level for the title. */
  as?: "h2" | "h3" | "h4";
  className?: string;
};

/**
 * A centred card explaining one benefit. The link is green-700: plain green
 * on this light grey would be 4.2:1, below AA.
 */
export function FeatureCard({ icon, title, description, link, as: Tag = "h3", className }: FeatureCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-card bg-linear-to-b from-surface-muted to-navy-50 px-6 py-7 text-center shadow-card",
        className,
      )}
    >
      <span aria-hidden="true" className="mb-1 text-green [&_svg]:size-16 [&_svg]:fill-green [&_svg]:stroke-white">
        {icon}
      </span>
      <Tag className="text-body-lg font-bold text-navy">{title}</Tag>
      <p className="max-w-56 text-small text-text">{description}</p>
      {link && (
        <Link
          href={link.href}
          className="group mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-small font-bold text-green-700 hover:underline"
        >
          {link.label}
          <ArrowRight
            aria-hidden="true"
            className="size-icon-sm transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        </Link>
      )}
    </div>
  );
}
