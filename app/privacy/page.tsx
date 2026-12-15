import type { Metadata } from "next";
import { ContentPage, ProseSections } from "@/components/layout/content-page";
import { PAGES_TEXT, ROUTES } from "@/lib/constants";

const t = PAGES_TEXT.privacy;

/** Update when the text changes. Draft until the owner approves it (spec 0002). */
const LAST_UPDATED = "15 December 2026";

export const metadata: Metadata = { title: t.metaTitle, description: t.intro };

export default function PrivacyPage() {
  return (
    <ContentPage href={ROUTES.privacy} title={t.title} intro={t.intro} draft={{ lastUpdated: LAST_UPDATED }}>
      <ProseSections sections={t.sections} />
    </ContentPage>
  );
}
