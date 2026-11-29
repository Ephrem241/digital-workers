import Link from "next/link";
import { Container } from "@/components/ui/container";
import { HOME_TEXT, NAV_TEXT, ROUTES, SITE } from "@/lib/constants";
import { Logo } from "./logo";

/**
 * Site footer. Contact details, social links and the Privacy / Terms pages
 * are left out until they exist: no placeholder links.
 */
export function SiteFooter() {
  const t = HOME_TEXT.footer;
  const linkClass =
    "inline-flex min-h-11 items-center text-small text-white/80 transition-colors hover:text-white sm:min-h-8";

  return (
    <footer className="mt-auto bg-navy text-white">
      <Container className="grid gap-10 py-12 md:grid-cols-[minmax(0,2fr)_1fr_1fr] lg:py-16">
        <div className="flex max-w-sm flex-col gap-4">
          <Logo theme="dark" href={ROUTES.home} />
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

      <div className="border-t border-white/15">
        <Container className="py-5 text-small text-white/70">
          <p>
            © {SITE.name}. {t.rights}
          </p>
        </Container>
      </div>
    </footer>
  );
}
