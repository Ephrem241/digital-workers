import type { Metadata } from "next";
import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";
import { FormAlert } from "@/components/forms/form-alert";
import { AuthCard } from "@/components/layout/auth-card";
import { AuthFormSkeleton, AuthShell } from "@/components/layout/auth-shell";
import { afterLoginPath, DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth";
import { isClerkConfigured } from "@/lib/clerk";
import { CLERK_AUTH_CARD } from "@/lib/clerk-appearance";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";

export const metadata: Metadata = { title: AUTH_TEXT.login.title, robots: { index: false } };

/**
 * Clerk sign in, in the tabbed auth card (spec 0006). A catch-all route,
 * because Clerk shows its own steps (for example a verification code) under
 * /login/... . After signing in the customer goes to `next` (same site paths
 * only; Clerk's own redirect_url is ignored).
 */
export default function LoginPage({ searchParams }: PageProps<"/login/[[...rest]]">) {
  return (
    <AuthShell
      mode="login"
      card={
        <Suspense
          fallback={
            <AuthCard mode="login">
              <AuthFormSkeleton />
            </AuthCard>
          }
        >
          {searchParams.then((sp) => (
            <AuthCard mode="login" next={sp.next}>
              <LoginContent next={safeNextPath(sp.next)} />
            </AuthCard>
          ))}
        </Suspense>
      }
    />
  );
}

function LoginContent({ next }: { next: string }) {
  if (!isClerkConfigured()) {
    return (
      <FormAlert tone="info" title={AUTH_TEXT.unavailableTitle}>
        {AUTH_TEXT.unavailableText}
      </FormAlert>
    );
  }
  return (
    <>
      {next !== DEFAULT_AFTER_LOGIN && <FormAlert tone="info" title={AUTH_TEXT.login.returnNotice} />}
      <SignIn
        path={ROUTES.login}
        routing="path"
        appearance={CLERK_AUTH_CARD}
        fallback={<AuthFormSkeleton />}
        forceRedirectUrl={afterLoginPath(next)}
        signUpForceRedirectUrl={afterLoginPath(next)}
        signUpUrl={next === DEFAULT_AFTER_LOGIN ? ROUTES.signup : ROUTES.signupThen(next)}
      />
    </>
  );
}
