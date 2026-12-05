"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";
import { signIn } from "@/lib/services/auth-actions";
import { FormAlert } from "./form-alert";
import { initialAuthState, SubmitButton, useFocusFirstError } from "./auth-form-utils";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, initialAuthState);
  const formRef = useFocusFirstError(state);
  const t = AUTH_TEXT;

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="next" value={next} />
      {state.status === "error" && state.message && <FormAlert tone="error" title={state.message} />}

      <Input
        id="login-email"
        name="email"
        type="email"
        label={t.fields.email}
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <div className="flex flex-col gap-2">
        <Input
          id="login-password"
          name="password"
          type="password"
          label={t.fields.password}
          autoComplete="current-password"
          required
          error={state.fieldErrors?.password}
        />
        <Link
          href={ROUTES.forgotPassword}
          className="inline-flex min-h-11 items-center self-start text-small font-semibold text-green underline-offset-4 hover:underline"
        >
          {t.login.forgot}
        </Link>
      </div>

      <SubmitButton pending={pending}>{t.login.submit}</SubmitButton>
    </form>
  );
}
