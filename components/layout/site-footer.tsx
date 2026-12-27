import { useId, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { ArrowUp, Mail, MapPin, Phone, Play } from "lucide-react";
import { Container } from "@/components/ui/container";
import { IconLink } from "@/components/ui/icon-button";
import { SocialIcon } from "@/components/ui/social-icons";
import { Swoosh } from "@/components/ui/swoosh";
import { FOOTER_SKYLINE, HOME_TEXT, ROUTES, SOCIAL_LINKS } from "@/lib/constants";
import { formatPhone, telHref } from "@/lib/contact-unlock";
import { getPublicSettings } from "@/lib/services/public-settings";
import { cn } from "@/lib/utils";
import { SiteLogo } from "./site-logo";

const linkClass =
  "inline-flex min-h-11 items-center text-small text-white/90 transition-colors hover:text-white hover:underline lg:min-h-9 xl:text-body pointer-coarse:min-h-11";
const titleClass = "text-h4 font-bold whitespace-nowrap text-white";
// A thin rule before each column on desktop, as in the design.
const columnClass = "lg:border-l lg:border-white/40 lg:pl-5 xl:pl-10";

/**
 * Site footer, from design/pc/Digital Workers Footer.png: green waves above
 * and below a navy band with a city skyline. The phone number and email
 * address come from Settings and show only once an admin fills them in; the
 * social column shows only once SOCIAL_LINKS has real addresses (specs 0002
 * and 0016).
 */
export async function SiteFooter() {
  const settings = await getPublicSettings();
  const t = HOME_TEXT.footer;

  return (
    // The bottom padding keeps the wave clear of the mobile tab bar.
    <footer className="relative mt-auto overflow-hidden pb-[calc(4rem+env(safe-area-inset-bottom))] text-white lg:pb-0">
      <TopWave />

      <div className="relative -mt-px bg-navy">
        <Skyline />
        <Container className="relative grid grid-cols-2 gap-x-6 gap-y-8 pt-6 pb-52 sm:pb-14 lg:flex lg:gap-5 lg:pt-8 xl:gap-10">
          <div className="col-span-2 flex flex-col items-start gap-4 lg:justify-center lg:pr-2">
            <SiteLogo theme="dark" size="lg" href={ROUTES.home} />
            <p className="text-body font-medium text-white">
              {t.slogan}
              <Swoosh className="mt-1.5 ml-[20%] h-1.5 w-3/5 -rotate-3 text-green-bright" />
            </p>
          </div>

          <nav aria-labelledby="footer-links-title" className={columnClass}>
            <h2 id="footer-links-title" className={titleClass}>
              {t.linksTitle}
            </h2>
            <ul className="mt-3 flex flex-col">
              {t.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={cn(linkClass, "gap-3")}>
                    <Play aria-hidden="true" className="size-3 shrink-0 fill-current text-green-bright" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {SOCIAL_LINKS.length > 0 && (
            <section aria-labelledby="footer-social-title" className={columnClass}>
              <h2 id="footer-social-title" className={titleClass}>
                {t.socialTitle}
              </h2>
              <ul className="mt-5 grid w-fit grid-cols-2 gap-4 xl:grid-cols-4">
                {SOCIAL_LINKS.map(({ platform, label, href }) => (
                  <li key={platform}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={label}
                      className="flex size-11 items-center justify-center rounded-full bg-white text-navy transition-colors hover:bg-green-100"
                    >
                      <SocialIcon platform={platform} className="size-icon-lg" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            aria-labelledby="footer-contact-title"
            // An email address needs the full width of a phone.
            className={cn(columnClass, settings.supportEmail && "max-sm:col-span-2")}
          >
            <h2 id="footer-contact-title" className={titleClass}>
              {t.contactTitle}
            </h2>
            <ContactList email={settings.supportEmail} phone={settings.supportPhone} />
          </section>
        </Container>
      </div>

      <div className="relative border-t border-white/70 bg-navy">
        <Container className="flex flex-col items-center gap-2 pt-4 pb-2 text-small text-white/90 sm:flex-row sm:justify-between lg:text-body">
          <p>
            <CopyrightLine name={settings.name} />
          </p>
          <div className="flex items-center gap-4">
            <nav aria-label={t.legalLabel}>
              <ul className="flex items-center gap-4">
                <li>
                  <Link href={ROUTES.privacy} className={linkClass}>
                    {t.privacy}
                  </Link>
                </li>
                <li aria-hidden="true" className="h-5 w-px bg-white/70" />
                <li>
                  <Link href={ROUTES.terms} className={linkClass}>
                    {t.terms}
                  </Link>
                </li>
              </ul>
            </nav>
            <IconLink href="#top" label={t.backToTop} tone="primary" size="sm">
              <ArrowUp aria-hidden="true" />
            </IconLink>
          </div>
        </Container>
      </div>

      <BottomWave />
    </footer>
  );
}

function ContactList({ email, phone }: { email: string | null; phone: string | null }) {
  const t = HOME_TEXT.footer;
  const tel = phone ? telHref(phone) : null;
  return (
    <ul className="mt-3 flex flex-col gap-1 lg:gap-2">
      {phone && tel && (
        <li>
          <a href={tel} aria-label={t.call(formatPhone(phone))} className={cn(linkClass, "gap-3")}>
            <ContactIcon>
              <Phone />
            </ContactIcon>
            {formatPhone(phone)}
          </a>
        </li>
      )}
      {email && (
        <li>
          <a href={`mailto:${email}`} aria-label={t.email(email)} className={cn(linkClass, "gap-3")}>
            <ContactIcon>
              <Mail />
            </ContactIcon>
            <span className="min-w-0 break-all">{email}</span>
          </a>
        </li>
      )}
      <li>
        <address className="flex min-h-11 items-center gap-3 text-small text-white/90 not-italic lg:min-h-9 xl:text-body">
          <ContactIcon>
            <MapPin />
          </ContactIcon>
          {t.address}
        </address>
      </li>
    </ul>
  );
}

function ContactIcon({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-green text-white [&_svg]:size-4.5"
    >
      {children}
    </span>
  );
}

/** "© <year> …". The year is read in a cached function, so the footer still prerenders. */
async function CopyrightLine({ name }: { name: string }) {
  "use cache";
  cacheLife("days");
  return HOME_TEXT.footer.rights(new Date().getFullYear(), name);
}

/**
 * The city skyline, faded into the navy: across the bottom on phones,
 * at the bottom right on wider screens. Decorative.
 */
function Skyline() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute right-0 bottom-0 h-52 w-full mask-t-from-50% mask-t-to-100% sm:h-72 sm:w-1/2 sm:mask-l-from-45% sm:mask-l-to-100% lg:h-48 lg:w-[32%] xl:h-full xl:mask-l-from-30% xl:mask-t-from-60%"
    >
      <Image
        src={FOOTER_SKYLINE}
        alt=""
        fill
        sizes="(min-width: 1024px) 32vw, 100vw"
        className="object-cover object-[75%_70%]"
      />
      {/* Evening tint, so the daylight picture sits in the navy band. */}
      <div className="absolute inset-0 bg-navy/45" />
    </div>
  );
}

const waveClass = "pointer-events-none relative block w-full";

/** Green wave with the navy band rising under it. Traced from the design. */
function TopWave() {
  const id = useId();
  return (
    <svg
      viewBox="0 -70 2048 262"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={cn(waveClass, "aspect-[2048/262] max-h-60 min-h-20")}
    >
      <defs>
        <linearGradient id={id}>
          <stop offset="0" stopColor="currentColor" className="text-green" />
          <stop offset="0.12" stopColor="currentColor" className="text-green-bright" />
          <stop offset="0.42" stopColor="currentColor" className="text-green-hover" />
          <stop offset="1" stopColor="currentColor" className="text-green" />
        </linearGradient>
      </defs>
      <path
        d="M0 132C80 84 160 72 240 73C420 75 560 142 800 142C1060 142 1290 66 1460 0C1640 -66 1850 -78 2048 -52V192H0Z"
        fill={`url(#${id})`}
      />
      <path
        d="M1200 114C1300 84 1380 38 1460 0C1640 -66 1850 -78 2048 -52V-30C1850 -56 1700 -30 1600 0C1450 48 1330 90 1200 114Z"
        className="fill-green-bright"
      />
      <path
        d="M0 190C110 125 200 103 300 103C480 103 620 163 1080 163C1450 163 1650 46 1900 46C1960 46 2010 50 2048 56V192H0Z"
        className="fill-navy"
      />
    </svg>
  );
}

/** The navy band's lower edge with a green ribbon under it. */
function BottomWave() {
  return (
    <svg
      viewBox="0 600 2048 150"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={cn(waveClass, "-mt-px aspect-[2048/150] max-h-36 min-h-12")}
    >
      <path
        d="M440 640C700 650 1000 745 1300 745C1600 745 1880 690 2048 657V600H440Z"
        className="fill-green"
      />
      <path
        d="M440 640C760 648 1030 728 1300 732C1600 734 1880 680 2048 640V600H440Z"
        className="fill-green-bright"
      />
      <path
        d="M0 600V694C120 650 230 639 350 639C700 639 1050 707 1290 707C1450 707 1500 672 1620 670C1750 668 1900 700 2048 612V600Z"
        className="fill-navy"
      />
    </svg>
  );
}
