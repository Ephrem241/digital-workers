import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";
import { FormAlert } from "@/components/forms/form-alert";
import { AuthCard } from "@/components/layout/auth-card";
import { AuthFormSkeleton, AuthShell } from "@/components/layout/auth-shell";
import { afterLoginPath, DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth";
import { isClerkConfigured } from "@/lib/clerk";
import { CLERK_AUTH_CARD } from "@/lib/clerk-appearance";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";

export const metadata: Metadata = { title: AUTH_TEXT.signup.title };

/**
 * Clerk sign up, in the tabbed auth card (spec 0006). A catch-all route,
 * because Clerk shows its own steps (email verification) under /signup/... .
 * After signing up the customer goes to `next` (same site paths only).
 */
export default function SignupPage({ searchParams }: PageProps<"/signup/[[...rest]]">) {
  return (
    <AuthShell
      mode="signup"
      card={
        <Suspense
          fallback={
            <AuthCard mode="signup">
              <AuthFormSkeleton fields={3} />
            </AuthCard>
          }
        >
          {searchParams.then((sp) => (
            <AuthCard mode="signup" next={sp.next}>
              <SignupContent next={safeNextPath(sp.next)} />
            </AuthCard>
          ))}
        </Suspense>
      }
    />
  );
}

function SignupContent({ next }: { next: string }) {
  if (!isClerkConfigured()) {
    return (
      <FormAlert tone="info" title={AUTH_TEXT.unavailableTitle}>
        {AUTH_TEXT.unavailableText}
      </FormAlert>
    );
  }
  return (
    <>
      {next !== DEFAULT_AFTER_LOGIN && <FormAlert tone="info" title={AUTH_TEXT.signup.returnNotice} />}
      <SignUp
        path={ROUTES.signup}
        routing="path"
        appearance={CLERK_AUTH_CARD}
        fallback={<AuthFormSkeleton fields={3} />}
        forceRedirectUrl={afterLoginPath(next)}
        signInForceRedirectUrl={afterLoginPath(next)}
        signInUrl={next === DEFAULT_AFTER_LOGIN ? ROUTES.login : ROUTES.loginThen(next)}
      />
    </>
  );
}
