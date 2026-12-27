import type { ReactNode } from "react";
import type { SocialPlatform } from "@/lib/constants";

/** Lucide has no brand icons, so these simple glyphs are drawn here (24px grid). */
const glyphs: Record<SocialPlatform, ReactNode> = {
  facebook: <path d="M14 8.5h3V4.6h-3.2c-2.9 0-4.6 1.8-4.6 4.6v2H6.5V15h2.7v7h4v-7h3l.6-3.8h-3.6V9.4c0-.6.3-.9.8-.9Z" />,
  telegram: (
    <path
      fillRule="evenodd"
      d="M21.4 3.6 2.7 10.8c-1 .4-1 1.1 0 1.4l4.7 1.5 1.8 5.5c.3.7.7.8 1.3.3l2.6-2.2 4.7 3.5c.8.5 1.5.2 1.7-.8l3-14.6c.2-1.4-.3-2-1.1-1.8ZM8.8 13.4l9-5.7c.5-.3.8 0 .5.3l-7.5 6.9-.4 3.2-1.6-4.7Z"
    />
  ),
  youtube: (
    <path
      fillRule="evenodd"
      d="M6 5h12a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4Zm4 3.8v6.4l5.5-3.2L10 8.8Z"
    />
  ),
  linkedin: (
    <path d="M4 9h3.8v11H4V9Zm1.9-5.4a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2ZM10 9h3.6v1.6c.6-1 1.8-1.9 3.5-1.9 3.3 0 3.9 2.2 3.9 5V20h-3.8v-5.6c0-1.3 0-2.6-1.6-2.6s-1.8 1.2-1.8 2.5V20H10V9Z" />
  ),
};

/** Decorative: the link around it carries the platform's name. */
export function SocialIcon({ platform, className }: { platform: SocialPlatform; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" className={className}>
      {glyphs[platform]}
    </svg>
  );
}
