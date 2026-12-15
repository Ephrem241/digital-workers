import type { Metadata } from "next";
import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";
import { FormAlert } from "@/components/forms/form-alert";
import { AuthFormSkeleton, AuthShell } from "@/components/layout/auth-shell";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth";
import { isClerkConfigured } from "@/lib/clerk";
import { CLERK_EMBEDDED } from "@/lib/clerk-appearance";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";

export const metadata: Metadata = { title: AUTH_TEXT.login.title, robots: { index: false } };

/**
 * Clerk sign in. A catch-all route, because Clerk shows its own steps (for
 * example a verification code) under /login/... . After signing in the
 * customer goes to `next` (same site paths only; Clerk's own redirect_url
 * is ignored).
 */
export default function LoginPage({ searchParams }: PageProps<"/login/[[...rest]]">) {
  const t = AUTH_TEXT;
  return (
    <AuthShell heading={t.login.heading} text={t.login.text}>
      {isClerkConfigured() ? (
        <Suspense fallback={<AuthFormSkeleton />}>
          {searchParams.then((sp) => (
            <LoginContent next={safeNextPath(sp.next)} />
          ))}
        </Suspense>
      ) : (
        <FormAlert tone="info" title={t.unavailableTitle}>
          {t.unavailableText}
        </FormAlert>
      )}
    </AuthShell>
  );
}

function LoginContent({ next }: { next: string }) {
  return (
    <>
      {next !== DEFAULT_AFTER_LOGIN && <FormAlert tone="info" title={AUTH_TEXT.login.returnNotice} />}
      <SignIn
        path={ROUTES.login}
        routing="path"
        appearance={CLERK_EMBEDDED}
        forceRedirectUrl={next}
        signUpForceRedirectUrl={next}
        signUpUrl={next === DEFAULT_AFTER_LOGIN ? ROUTES.signup : ROUTES.signupThen(next)}
      />
    </>
  );
}
