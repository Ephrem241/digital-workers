import type { Metadata } from "next";
import { MapPin } from "lucide-react";
import { ContentPage } from "@/components/layout/content-page";
import { Alert } from "@/components/ui/alert";
import { IconCircle } from "@/components/ui/icon-circle";
import { HOME_TEXT, PAGES_TEXT, ROUTES } from "@/lib/constants";

const t = PAGES_TEXT.contact;

export const metadata: Metadata = { title: t.metaTitle, description: t.intro };

/**
 * Only real details are listed. Phone and email are added when the owner
 * provides them (spec 0002); there is no contact form because nothing
 * would receive it.
 */
export default function ContactPage() {
  return (
    <ContentPage href={ROUTES.contact} title={t.title} intro={t.intro}>
      <div className="flex items-center gap-4 rounded-card border border-border bg-surface p-5 shadow-card">
        <IconCircle size="lg">
          <MapPin />
        </IconCircle>
        <div>
          <p className="text-small text-muted">{t.locationLabel}</p>
          <address className="text-body font-bold text-navy not-italic">{HOME_TEXT.footer.address}</address>
        </div>
      </div>
      <Alert tone="info" title={t.soonTitle}>
        {t.soonText}
      </Alert>
    </ContentPage>
  );
}
