import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";
import { COMING_SOON_TEXT, ROUTES } from "@/lib/constants";

export const metadata: Metadata = { title: COMING_SOON_TEXT.pages.browse.title };

// Placeholder until worker discovery (build step 2) is implemented.
export default function BrowsePage() {
  return <ComingSoon page="browse" currentHref={ROUTES.browse} />;
}
