import type { Metadata } from "next";
import Link from "next/link";
import { FormAlert } from "@/components/forms/form-alert";
import { ForgotPasswordForm } from "@/components/forms/forgot-password-form";
import { AuthShell } from "@/components/layout/auth-shell";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = { title: AUTH_TEXT.forgot.title, robots: { index: false } };

export default function ForgotPasswordPage() {
  const t = AUTH_TEXT;
  return (
    <AuthShell heading={t.forgot.heading} text={t.forgot.text}>
      {isSupabaseConfigured() ? (
        <ForgotPasswordForm />
      ) : (
        <FormAlert tone="info" title={t.unavailableTitle}>
          {t.unavailableText}
        </FormAlert>
      )}
      <p className="border-t border-border pt-5 text-center text-small">
        <Link
          href={ROUTES.login}
          className="font-semibold text-green underline-offset-4 hover:underline"
        >
          {t.forgot.back}
        </Link>
      </p>
    </AuthShell>
  );
}
