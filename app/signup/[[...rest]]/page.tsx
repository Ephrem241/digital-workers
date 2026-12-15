import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";
import { FormAlert } from "@/components/forms/form-alert";
import { AuthFormSkeleton, AuthShell } from "@/components/layout/auth-shell";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth";
import { isClerkConfigured } from "@/lib/clerk";
import { CLERK_EMBEDDED } from "@/lib/clerk-appearance";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";

export const metadata: Metadata = { title: AUTH_TEXT.signup.title };

/**
 * Clerk sign up. A catch-all route, because Clerk shows its own steps (email
 * verification) under /signup/... . After signing up the customer goes to
 * `next` (same site paths only).
 */
export default function SignupPage({ searchParams }: PageProps<"/signup/[[...rest]]">) {
  const t = AUTH_TEXT;
  return (
    <AuthShell heading={t.signup.heading} text={t.signup.text}>
      {isClerkConfigured() ? (
        <Suspense fallback={<AuthFormSkeleton fields={3} />}>
          {searchParams.then((sp) => (
            <SignupContent next={safeNextPath(sp.next)} />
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

function SignupContent({ next }: { next: string }) {
  return (
    <SignUp
      path={ROUTES.signup}
      routing="path"
      appearance={CLERK_EMBEDDED}
      forceRedirectUrl={next}
      signInForceRedirectUrl={next}
      signInUrl={next === DEFAULT_AFTER_LOGIN ? ROUTES.login : ROUTES.loginThen(next)}
    />
  );
}
