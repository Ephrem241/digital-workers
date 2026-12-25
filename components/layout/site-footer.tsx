import Link from "next/link";
import { cacheLife } from "next/cache";
import { ArrowUp, Mail, MapPin, Phone } from "lucide-react";
import { Container } from "@/components/ui/container";
import { IconLink } from "@/components/ui/icon-button";
import { HOME_TEXT, ROUTES } from "@/lib/constants";
import { formatPhone, telHref } from "@/lib/contact-unlock";
import { getPublicSettings } from "@/lib/services/public-settings";
import { SiteLogo } from "./site-logo";

/**
 * Site footer, as in the approved desktop design. The phone number and email
 * address come from Settings and show only once an admin fills them in; there
 * are no social links yet (specs 0002 and 0016).
 */
export async function SiteFooter() {
  const settings = await getPublicSettings();
  const t = HOME_TEXT.footer;
  const linkClass =
    "inline-flex min-h-11 items-center text-small text-white/85 transition-colors hover:text-white sm:min-h-8";

  return (
    <footer className="relative mt-auto overflow-hidden bg-navy pb-[calc(4rem+env(safe-area-inset-bottom))] text-white lg:pb-0">
      <Skyline />
      <Container className="relative grid grid-cols-2 gap-x-6 gap-y-8 py-10 sm:gap-10 sm:py-12 md:grid-cols-[minmax(0,1.4fr)_1fr_1fr] lg:grid-cols-[minmax(0,1.3fr)_1fr_1.2fr_minmax(0,1.6fr)] lg:py-14">
        <div className="col-span-2 flex max-w-xs flex-col gap-3 md:col-span-1">
          <SiteLogo theme="dark" href={ROUTES.home} />
          <p className="text-small font-semibold text-white">
            {t.slogan}
            <span aria-hidden="true" className="mt-1.5 block h-0.5 w-16 rounded-full bg-accent" />
          </p>
        </div>

        <nav aria-labelledby="footer-links-title">
          <h2 id="footer-links-title" className="text-body font-bold text-white">
            {t.linksTitle}
          </h2>
          <ul className="mt-3 flex flex-col">
            {t.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <section aria-labelledby="footer-contact-title">
          <h2 id="footer-contact-title" className="text-body font-bold text-white">
            {t.contactTitle}
          </h2>
          <address className="mt-4 flex items-start gap-2.5 text-small text-white/85 not-italic">
            <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-white" />
            {t.address}
          </address>
          <SupportLinks email={settings.supportEmail} phone={settings.supportPhone} linkClass={linkClass} />
        </section>
      </Container>

      <div className="relative border-t border-white/15">
        <Container className="flex flex-col items-center gap-3 py-5 text-small text-white/75 sm:flex-row sm:justify-between">
          <p>
            <CopyrightLine name={settings.name} />
          </p>
          <div className="flex items-center gap-4">
            <nav aria-label={t.legalLabel}>
              <ul className="flex items-center gap-3">
                <li>
                  <Link href={ROUTES.privacy} className={linkClass}>
                    {t.privacy}
                  </Link>
                </li>
                <li aria-hidden="true" className="h-4 w-px bg-white/30" />
                <li>
                  <Link href={ROUTES.terms} className={linkClass}>
                    {t.terms}
                  </Link>
                </li>
              </ul>
            </nav>
            <IconLink href="#top" label={t.backToTop} tone="primary" size="md">
              <ArrowUp aria-hidden="true" />
            </IconLink>
          </div>
        </Container>
      </div>
    </footer>
  );
}

function SupportLinks({ email, phone, linkClass }: { email: string | null; phone: string | null; linkClass: string }) {
  const tel = phone ? telHref(phone) : null;
  if (!email && !tel) return null;
  const t = HOME_TEXT.footer;
  return (
    <ul className="mt-2 flex flex-col">
      {phone && tel && (
        <li>
          <a href={tel} aria-label={t.call(formatPhone(phone))} className={`${linkClass} gap-2.5`}>
            <Phone aria-hidden="true" className="size-4 shrink-0" />
            {formatPhone(phone)}
          </a>
        </li>
      )}
      {email && (
        <li>
          <a href={`mailto:${email}`} aria-label={t.email(email)} className={`${linkClass} gap-2.5`}>
            <Mail aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 break-all">{email}</span>
          </a>
        </li>
      )}
    </ul>
  );
}

/** "© <year> …". The year is read in a cached function, so the footer still prerenders. */
async function CopyrightLine({ name }: { name: string }) {
  "use cache";
  cacheLife("days");
  return HOME_TEXT.footer.rights(new Date().getFullYear(), name);
}

/** A city skyline with trees on a green hill, bottom right. Decorative. */
function Skyline() {
  return (
    <svg
      viewBox="0 0 360 150"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute right-0 bottom-20 hidden h-40 w-auto lg:block"
    >
      <g className="fill-navy-100/25">
        <rect x="40" y="92" width="26" height="58" />
        <rect x="70" y="72" width="20" height="78" />
        <rect x="94" y="100" width="30" height="50" />
        <path d="M150 150V60h22v90Z" />
        <path d="M161 8 168 60h-14Z" />
        <rect x="176" y="82" width="28" height="68" />
        <rect x="210" y="56" width="24" height="94" />
        <rect x="240" y="96" width="34" height="54" />
        <rect x="280" y="74" width="22" height="76" />
        <rect x="306" y="104" width="40" height="46" />
      </g>
      <path d="M0 150C70 128 150 124 220 132s110 4 140 0v18Z" className="fill-green" />
      <g className="fill-green-bright">
        <circle cx="34" cy="126" r="13" />
        <circle cx="122" cy="118" r="15" />
        <circle cx="236" cy="120" r="12" />
        <circle cx="330" cy="114" r="14" />
      </g>
      <g className="fill-green">
        <rect x="32" y="134" width="4" height="10" />
        <rect x="120" y="128" width="4" height="12" />
        <rect x="234" y="128" width="4" height="10" />
        <rect x="328" y="124" width="4" height="10" />
      </g>
    </svg>
  );
}
