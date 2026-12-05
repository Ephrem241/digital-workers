import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { SignupForm } from "@/components/forms/signup-form";
import { AuthFormSkeleton, AuthShell } from "@/components/layout/auth-shell";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = { title: AUTH_TEXT.signup.title };

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  const t = AUTH_TEXT;
  return (
    <AuthShell heading={t.signup.heading} text={t.signup.text}>
      {isSupabaseConfigured() ? (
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
  const t = AUTH_TEXT;
  return (
    <>
      <SignupForm next={next} />
      <p className="border-t border-border pt-5 text-center text-small text-muted">
        {t.signup.haveAccount}{" "}
        <Link
          href={next === DEFAULT_AFTER_LOGIN ? ROUTES.login : ROUTES.loginThen(next)}
          className="font-semibold text-green underline-offset-4 hover:underline"
        >
          {t.signup.toLogin}
        </Link>
      </p>
    </>
  );
}
