import { ArrowLeft, UserRoundX } from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { IconCircle } from "@/components/ui/icon-circle";
import { PROFILE_TEXT, ROUTES } from "@/lib/constants";

export default function WorkerNotFound() {
  const t = PROFILE_TEXT.notFound;
  return (
    <>
      <SiteHeader currentHref={ROUTES.browse} />
      <main id="main" className="flex flex-1 items-center py-20">
        <Container>
          <div className="mx-auto flex max-w-xl flex-col items-center gap-5 text-center">
            <IconCircle size="lg">
              <UserRoundX />
            </IconCircle>
            <h1 className="text-h2">{t.title}</h1>
            <p className="text-body-lg text-muted">{t.text}</p>
            <ButtonLink
              href={ROUTES.browse}
              variant="outline"
              leadingIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
            >
              {t.browse}
            </ButtonLink>
          </div>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
