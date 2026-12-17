import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** A titled card on the dashboard, with an optional "View All" link. */
export function Panel({
  id,
  title,
  icon,
  link,
  className,
  children,
}: {
  id: string;
  title: string;
  /** A coloured Lucide icon; decorative. */
  icon: ReactNode;
  link?: { href: string; text: string; label: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card role="region" aria-labelledby={id} className={cn("flex min-w-0 flex-col gap-4", className)}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <PanelTitle id={id} title={title} icon={icon} />
        {link && (
          <Link
            href={link.href}
            aria-label={link.label}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-small font-semibold text-green underline-offset-4 hover:underline"
          >
            {link.text}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </Card>
  );
}

export function PanelTitle({ id, title, icon }: { id: string; title: string; icon: ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-3 text-h4 [&_svg]:size-6 [&_svg]:shrink-0">
      <span aria-hidden="true" className="contents">{icon}</span>
      {title}
    </h2>
  );
}

/** In place of a list or chart that has nothing to show. */
export function PanelEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-control bg-surface-muted px-4 py-6 text-center text-small text-text">{children}</p>;
}
