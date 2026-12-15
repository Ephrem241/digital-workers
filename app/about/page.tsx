import type { Metadata } from "next";
import { ContentPage, ProseSections } from "@/components/layout/content-page";
import { PAGES_TEXT, ROUTES } from "@/lib/constants";

const t = PAGES_TEXT.about;

export const metadata: Metadata = { title: t.metaTitle, description: t.intro };

export default function AboutPage() {
  return (
    <ContentPage href={ROUTES.about} title={t.title} intro={t.intro}>
      <ProseSections sections={t.sections} />
    </ContentPage>
  );
}
