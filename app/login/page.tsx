import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { LoginForm } from "@/components/forms/login-form";
import { AuthFormSkeleton, AuthShell } from "@/components/layout/auth-shell";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = { title: AUTH_TEXT.login.title, robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = AUTH_TEXT;
  return (
    <AuthShell heading={t.login.heading} text={t.login.text}>
      {isSupabaseConfigured() ? (
        <Suspense fallback={<AuthFormSkeleton />}>
          {searchParams.then((sp) => (
            <LoginContent next={safeNextPath(sp.next)} linkError={sp.error === "link"} />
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

function LoginContent({ next, linkError }: { next: string; linkError: boolean }) {
  const t = AUTH_TEXT;
  return (
    <>
      {linkError && <FormAlert tone="error" title={t.errors.linkInvalid} />}
      {!linkError && next !== DEFAULT_AFTER_LOGIN && (
        <FormAlert tone="info" title={t.login.returnNotice} />
      )}
      <LoginForm next={next} />
      <p className="border-t border-border pt-5 text-center text-small text-muted">
        {t.login.noAccount}{" "}
        <Link
          href={next === DEFAULT_AFTER_LOGIN ? ROUTES.signup : ROUTES.signupThen(next)}
          className="font-semibold text-green underline-offset-4 hover:underline"
        >
          {t.login.toSignup}
        </Link>
      </p>
    </>
  );
}
