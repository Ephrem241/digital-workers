import { ArrowLeft, Clock } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { IconCircle } from "@/components/ui/icon-circle";
import { COMING_SOON_TEXT, ROUTES } from "@/lib/constants";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "@/components/navigation/site-header";

/**
 * Honest placeholder for a route that is linked from the site but not built
 * yet. Replace the page that uses it when the feature ships.
 */
export function ComingSoon({
  page,
  currentHref,
}: {
  page: keyof typeof COMING_SOON_TEXT.pages;
  currentHref?: string;
}) {
  const t = COMING_SOON_TEXT.pages[page];
  return (
    <>
      <SiteHeader currentHref={currentHref} />
      <main id="main" className="flex flex-1 items-center py-20">
        <Container>
          <div className="mx-auto flex max-w-xl flex-col items-center gap-5 text-center">
          <IconCircle size="lg">
            <Clock />
          </IconCircle>
          <p className="text-small font-semibold tracking-wide text-green uppercase">
            {COMING_SOON_TEXT.eyebrow}
          </p>
          <h1 className="text-h2">{t.title}</h1>
          <p className="text-body-lg text-muted">{t.text}</p>
          <ButtonLink
            href={ROUTES.home}
            variant="outline"
            leadingIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
          >
            {COMING_SOON_TEXT.backHome}
          </ButtonLink>
          </div>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
