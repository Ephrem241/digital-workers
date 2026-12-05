import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, KeyRound, LogOut, UserRound } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { IconCircle } from "@/components/ui/icon-circle";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { signOut } from "@/lib/services/auth-actions";
import { getCurrentUser } from "@/lib/services/auth";
import type { CurrentUser } from "@/types";

export const metadata: Metadata = { title: ACCOUNT_TEXT.title, robots: { index: false } };

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <>
      <SiteHeader currentHref={ROUTES.account} />
      <main id="main" className="flex-1 py-10 sm:py-14">
        <Container>
          <Suspense fallback={<AccountSkeleton />}>
            {searchParams.then((sp) => (
              <AccountContent passwordUpdated={sp.updated === "password"} />
            ))}
          </Suspense>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}

async function AccountContent({ passwordUpdated }: { passwordUpdated: boolean }) {
  // proxy.ts already redirects signed-out visitors; this is the real check.
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.loginThen(ROUTES.account));

  const t = ACCOUNT_TEXT;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <p className="text-small font-semibold tracking-wide text-green-700 uppercase">{t.title}</p>
        <h1 className="text-h2">{t.greeting(user.fullName)}</h1>
      </div>

      {passwordUpdated && <FormAlert tone="success" title={t.passwordChanged} />}

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr] lg:items-start">
        <AccountDetails user={user} />
        <Card className="flex flex-col items-start gap-4" role="region" aria-labelledby="contacts-title">
          <h2 id="contacts-title" className="text-h4">
            {t.contactsTitle}
          </h2>
          <p className="text-muted">{t.contactsText}</p>
          <ButtonLink
            href={ROUTES.browse}
            variant="outline"
            size="md"
            trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
          >
            {t.browse}
          </ButtonLink>
        </Card>
      </div>
    </div>
  );
}

function AccountDetails({ user }: { user: CurrentUser }) {
  const t = ACCOUNT_TEXT;
  const since = user.createdAt
    ? new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "Africa/Addis_Ababa" }).format(
        new Date(user.createdAt),
      )
    : null;

  return (
    <Card className="flex flex-col gap-5" role="region" aria-labelledby="details-title">
      <div className="flex items-center gap-3">
        <IconCircle>
          <UserRound />
        </IconCircle>
        <h2 id="details-title" className="text-h4">
          {t.details}
        </h2>
      </div>
      <dl className="flex flex-col gap-3 text-small">
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted">{t.name}</dt>
          <dd className="font-semibold break-words text-navy">{user.fullName || t.notSet}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted">{t.email}</dt>
          <dd className="font-semibold break-all text-navy">{user.email}</dd>
        </div>
        {since && (
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted">{t.memberSince}</dt>
            <dd className="font-semibold text-navy">{since}</dd>
          </div>
        )}
      </dl>
      <div className="flex flex-col gap-3 border-t border-border pt-5">
        <ButtonLink
          href={ROUTES.accountPassword}
          variant="outline"
          size="md"
          fullWidth
          leadingIcon={<KeyRound aria-hidden="true" className="size-4" />}
        >
          {t.changePassword}
        </ButtonLink>
        <form action={signOut}>
          <Button
            type="submit"
            variant="ghost"
            size="md"
            fullWidth
            leadingIcon={<LogOut aria-hidden="true" className="size-4" />}
          >
            {t.signOut}
          </Button>
        </form>
      </div>
    </Card>
  );
}

function AccountSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <p className="sr-only">{ACCOUNT_TEXT.loading}</p>
      <div aria-hidden="true" className="flex animate-pulse flex-col gap-8 motion-reduce:animate-none">
        <div className="h-12 w-64 rounded-control bg-surface-muted" />
        <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
          <div className="h-80 rounded-card bg-surface-muted" />
          <div className="h-48 rounded-card bg-surface-muted" />
        </div>
      </div>
    </div>
  );
}
