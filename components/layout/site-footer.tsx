import Link from "next/link";
import { Container } from "@/components/ui/container";
import { HOME_TEXT, NAV_TEXT, ROUTES, SITE } from "@/lib/constants";
import { Logo } from "./logo";

/**
 * Site footer. Contact details, social links and the Privacy / Terms pages
 * are left out until they exist: no placeholder links or invented details.
 */
export function SiteFooter() {
  const t = HOME_TEXT.footer;
  const linkClass =
    "inline-flex min-h-11 items-center text-small text-white/85 transition-colors hover:text-white sm:min-h-8";

  return (
    <footer className="relative mt-auto overflow-hidden bg-navy pb-[calc(4rem+env(safe-area-inset-bottom))] text-white lg:pb-0">
      <Skyline />
      <Container className="relative grid grid-cols-2 gap-x-6 gap-y-8 py-10 sm:gap-10 sm:py-12 md:grid-cols-[minmax(0,1.4fr)_1fr_1fr] lg:grid-cols-[minmax(0,1.2fr)_1fr_1fr_minmax(0,1.3fr)] lg:py-14">
        <div className="col-span-2 flex max-w-xs flex-col gap-3 md:col-span-1">
          <Logo theme="dark" href={ROUTES.home} />
          <p className="text-small font-semibold text-white">
            {t.slogan}
            <span aria-hidden="true" className="mt-1.5 block h-0.5 w-16 rounded-full bg-warning" />
          </p>
          <p className="text-small text-white/80">{t.description}</p>
        </div>

        <nav aria-labelledby="footer-links-title">
          <h2 id="footer-links-title" className="text-body font-bold text-white">
            {t.linksTitle}
          </h2>
          <ul className="mt-3 flex flex-col">
            {NAV_TEXT.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-labelledby="footer-account-title">
          <h2 id="footer-account-title" className="text-body font-bold text-white">
            {t.accountTitle}
          </h2>
          <ul className="mt-3 flex flex-col">
            <li>
              <Link href={ROUTES.login} className={linkClass}>
                {NAV_TEXT.login}
              </Link>
            </li>
            <li>
              <Link href={ROUTES.signup} className={linkClass}>
                {NAV_TEXT.signup}
              </Link>
            </li>
          </ul>
        </nav>
      </Container>

      <div className="relative border-t border-white/15">
        <Container className="py-5 text-center text-small text-white/75 sm:text-left">
          <p>
            © {SITE.name}. {t.rights}
          </p>
        </Container>
      </div>
    </footer>
  );
}

/** A simple city skyline with trees in the bottom-right corner. Decorative. */
function Skyline() {
  return (
    <svg
      viewBox="0 0 360 150"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute right-0 bottom-14 hidden h-36 w-auto lg:block"
    >
      <g className="fill-white/10">
        <rect x="40" y="90" width="26" height="60" />
        <rect x="70" y="70" width="20" height="80" />
        <rect x="94" y="100" width="30" height="50" />
        <rect x="150" y="52" width="22" height="98" />
        <path d="M161 10 166 52H156Z" />
        <rect x="176" y="80" width="28" height="70" />
        <rect x="210" y="60" width="24" height="90" />
        <rect x="240" y="96" width="34" height="54" />
        <rect x="280" y="74" width="22" height="76" />
        <rect x="306" y="104" width="40" height="46" />
      </g>
      <g className="fill-green">
        <circle cx="30" cy="132" r="14" />
        <circle cx="128" cy="128" r="16" />
        <circle cx="232" cy="134" r="12" />
        <circle cx="338" cy="130" r="15" />
      </g>
      <rect x="0" y="146" width="360" height="4" className="fill-green" />
    </svg>
  );
}
