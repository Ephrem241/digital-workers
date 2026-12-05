import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SectionHeadingProps = {
  title: string;
  description?: string;
  /** Heading level; defaults to h2 so pages keep one h1. */
  as?: "h2" | "h3";
  align?: "left" | "center";
  /** "lg" is the H2 scale; "md" the H3 scale, for denser sections. */
  size?: "lg" | "md";
  /** Decorative lines either side of a centred title. */
  rules?: boolean;
  /** Optional action on the right (for example a "See all" link). */
  action?: ReactNode;
  id?: string;
  className?: string;
};

export function SectionHeading({
  title,
  description,
  as: Tag = "h2",
  align = "left",
  size = "lg",
  rules = false,
  action,
  id,
  className,
}: SectionHeadingProps) {
  const centred = align === "center";
  const heading = (
    <Tag
      id={id}
      className={size === "md" ? "text-h3 font-bold" : Tag === "h3" ? "text-h3" : "text-h2"}
    >
      {title}
    </Tag>
  );

  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        centred ? "items-center text-center" : "sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className={cn("flex max-w-3xl flex-col gap-2", centred && "items-center")}>
        {rules && centred ? (
          <div className="flex items-center gap-4 sm:gap-6">
            <Rule side="left" />
            {heading}
            <Rule side="right" />
          </div>
        ) : (
          heading
        )}
        {description && (
          <p className={cn(size === "lg" ? "text-body-lg" : "text-body", "text-muted")}>{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/** A thin line that fades out away from the title. Decorative. */
function Rule({ side }: { side: "left" | "right" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "hidden h-0.5 w-16 rounded-full sm:block md:w-28",
        side === "left" ? "bg-linear-to-l from-green to-transparent" : "bg-linear-to-r from-green to-transparent",
      )}
    />
  );
}
