import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { NewPasswordForm } from "@/components/forms/new-password-form";
import { AuthFormSkeleton, AuthShell } from "@/components/layout/auth-shell";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/services/auth";

export const metadata: Metadata = { title: AUTH_TEXT.newPassword.title, robots: { index: false } };

/** Change password. Also where the password-reset email link lands, already signed in. */
export default function AccountPasswordPage() {
  const t = AUTH_TEXT.newPassword;
  return (
    <AuthShell heading={t.heading} text={t.text}>
      <Suspense fallback={<AuthFormSkeleton />}>
        <PasswordContent />
      </Suspense>
      <p className="border-t border-border pt-5 text-center text-small">
        <Link
          href={ROUTES.account}
          className="font-semibold text-green underline-offset-4 hover:underline"
        >
          {t.back}
        </Link>
      </p>
    </AuthShell>
  );
}

async function PasswordContent() {
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.loginThen(ROUTES.accountPassword));
  return <NewPasswordForm />;
}
