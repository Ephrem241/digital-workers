import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SectionHeadingProps = {
  title: string;
  description?: string;
  /** Extra classes for the description, for example to hide it on phones. */
  descriptionClassName?: string;
  /** Heading level; defaults to h2 so pages keep one h1. */
  as?: "h2" | "h3";
  align?: "left" | "center";
  /**
   * With align="center": "lg" keeps the heading left-aligned, with the action
   * beside it, below the lg breakpoint, and centres it from lg up.
   */
  centerFrom?: "base" | "lg";
  /** "lg" is the H2 scale; "md" the H3 scale, for denser sections. */
  size?: "lg" | "md";
  /** Decorative lines either side of a centred title. */
  rules?: boolean;
  /** A 4px green bar before a left-aligned title, as on the design system board. */
  bar?: boolean;
  /** Optional action on the right (for example a "See all" link). */
  action?: ReactNode;
  id?: string;
  className?: string;
};

export function SectionHeading({
  title,
  description,
  descriptionClassName,
  as: Tag = "h2",
  align = "left",
  centerFrom = "base",
  size = "lg",
  rules = false,
  bar = false,
  action,
  id,
  className,
}: SectionHeadingProps) {
  const centred = align === "center";
  const centredLg = centred && centerFrom === "lg";
  const headingSize =
    size === "md"
      ? "text-h3 font-bold"
      : Tag === "h3"
        ? "text-h3"
        : centredLg
          ? "text-h3 font-bold lg:text-h2"
          : "text-h2";
  const heading = (
    <Tag
      id={id}
      className={cn(
        headingSize,
        bar &&
          "relative pl-3.5 before:absolute before:inset-y-[0.2em] before:left-0 before:w-1 before:rounded-full before:bg-green before:content-['']",
      )}
    >
      {title}
    </Tag>
  );

  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        centredLg
          ? "flex-row items-end justify-between lg:flex-col lg:items-center lg:text-center"
          : centred
            ? "items-center text-center"
            : "sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div
        className={cn(
          "flex max-w-3xl flex-col gap-2",
          centredLg ? "min-w-0 lg:items-center" : centred && "items-center",
        )}
      >
        {rules && centred ? (
          <div className="flex items-center gap-3 sm:gap-6">
            <Rule side="left" from={centredLg ? "lg" : "base"} />
            {heading}
            <Rule side="right" from={centredLg ? "lg" : "base"} />
          </div>
        ) : (
          heading
        )}
        {description && (
          <p className={cn(size === "lg" ? "text-body-lg" : "text-body", "text-muted", descriptionClassName)}>
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

/** A thin line that fades out away from the title. Decorative. */
function Rule({ side, from }: { side: "left" | "right"; from: "base" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "h-0.5 w-7 shrink-0 rounded-full sm:w-16 md:w-28",
        from === "lg" ? "hidden lg:block" : "block",
        side === "left" ? "bg-linear-to-l from-green to-transparent" : "bg-linear-to-r from-green to-transparent",
      )}
    />
  );
}
