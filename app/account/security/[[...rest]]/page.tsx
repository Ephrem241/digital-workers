import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { UserProfile } from "@clerk/nextjs";
import { AccountPageHeading } from "@/components/account/page-heading";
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
    <>
      <AccountPageHeading title={t.heading} text={t.text} />
      {isClerkConfigured() ? (
        <Suspense fallback={<p className="sr-only">{ACCOUNT_TEXT.loading}</p>}>
          <SecurityContent />
        </Suspense>
      ) : (
        <FormAlert tone="info" title={AUTH_TEXT.unavailableTitle}>
          {AUTH_TEXT.unavailableText}
        </FormAlert>
      )}
    </>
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
