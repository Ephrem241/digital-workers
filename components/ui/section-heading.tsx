import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SectionHeadingProps = {
  title: string;
  description?: string;
  /** Heading level; defaults to h2 so pages keep one h1. */
  as?: "h2" | "h3";
  align?: "left" | "center";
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
  action,
  id,
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        align === "center"
          ? "items-center text-center"
          : "sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className={cn("flex max-w-2xl flex-col gap-2", align === "center" && "items-center")}>
        <Tag id={id} className={Tag === "h2" ? "text-h2" : "text-h3"}>
          {title}
        </Tag>
        {description && <p className="text-body-lg text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
