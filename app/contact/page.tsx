import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ArrowRight, Headset, Mail, MapPin, Phone } from "lucide-react";
import { ContentPage } from "@/components/layout/content-page";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { IconCircle } from "@/components/ui/icon-circle";
import { HOME_TEXT, PAGES_TEXT, ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { formatPhone, telHref } from "@/lib/contact-unlock";
import { getPublicSettings } from "@/lib/services/public-settings";

const t = PAGES_TEXT.contact;
const s = SUPPORT_TEXT.customer.contactPage;

export const metadata: Metadata = { title: t.metaTitle, description: t.intro };

/**
 * Only real details are listed. Phone and email show once an admin saves
 * them in Settings (spec 0016). Requests go through support tickets in the
 * customer's account (spec 0019), which asks a visitor to log in.
 */
export default async function ContactPage() {
  const { supportEmail, supportPhone } = await getPublicSettings();
  const tel = supportPhone ? telHref(supportPhone) : null;
  const link = "break-all underline underline-offset-4 hover:text-green-700";
  return (
    <ContentPage href={ROUTES.contact} title={t.title} intro={t.intro}>
      <div className="flex flex-col gap-4 rounded-card bg-green-50 p-5 shadow-card sm:flex-row sm:items-center">
        <Headset aria-hidden="true" className="size-10 shrink-0 text-green" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-h4">{s.title}</h2>
          <p className="text-text">{s.text}</p>
        </div>
        <ButtonLink href={ROUTES.accountSupport} size="md" trailingIcon={<ArrowRight aria-hidden="true" />}>
          {s.cta}
        </ButtonLink>
      </div>
      <Detail icon={<MapPin />} label={t.locationLabel}>
        <address className="not-italic">{HOME_TEXT.footer.address}</address>
      </Detail>
      {supportPhone && tel && (
        <Detail icon={<Phone />} label={t.phoneLabel}>
          <a href={tel} className={link}>
            {formatPhone(supportPhone)}
          </a>
        </Detail>
      )}
      {supportEmail && (
        <Detail icon={<Mail />} label={t.emailLabel}>
          <a href={`mailto:${supportEmail}`} className={link}>
            {supportEmail}
          </a>
        </Detail>
      )}
      {!tel && !supportEmail && (
        <Alert tone="info" title={t.soonTitle}>
          {t.soonText}
        </Alert>
      )}
    </ContentPage>
  );
}

function Detail({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-card border border-border bg-surface p-5 shadow-card">
      <IconCircle size="lg">{icon}</IconCircle>
      <div className="min-w-0">
        <p className="text-small text-muted">{label}</p>
        <div className="text-body font-bold text-navy">{children}</div>
      </div>
    </div>
  );
}
