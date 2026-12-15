import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { UserProfile } from "@clerk/nextjs";
import { AccountFrame } from "@/components/account/account-frame";
import { FormAlert } from "@/components/forms/form-alert";
import { AUTH_TEXT, ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { isClerkConfigured } from "@/lib/clerk";
import { getSessionSummary } from "@/lib/services/auth";

export const metadata: Metadata = { title: ACCOUNT_TEXT.securityPage.title, robots: { index: false } };

/**
 * Email, password and sessions, managed by Clerk's <UserProfile>. A
 * catch-all route because Clerk shows its own sub pages under it.
 */
export default function AccountSecurityPage() {
  const t = ACCOUNT_TEXT.securityPage;
  return (
    <AccountFrame section="contacts" heading={<h1 className="text-h2">{t.heading}</h1>}>
      <p className="text-muted">{t.text}</p>
      {isClerkConfigured() ? (
        <Suspense fallback={<p className="sr-only">{ACCOUNT_TEXT.loading}</p>}>
          <SecurityContent />
        </Suspense>
      ) : (
        <FormAlert tone="info" title={AUTH_TEXT.unavailableTitle}>
          {AUTH_TEXT.unavailableText}
        </FormAlert>
      )}
      <p className="text-small">
        <Link href={ROUTES.account} className="font-semibold text-green underline-offset-4 hover:underline">
          {t.back}
        </Link>
      </p>
    </AccountFrame>
  );
}

async function SecurityContent() {
  const { signedIn } = await getSessionSummary();
  if (!signedIn) redirect(ROUTES.loginThen(ROUTES.accountSecurity));
  return (
    <div className="max-w-full overflow-x-auto">
      <UserProfile path={ROUTES.accountSecurity} routing="path" />
    </div>
  );
}
