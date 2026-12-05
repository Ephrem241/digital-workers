"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth";
import { AUTH_TEXT } from "@/lib/constants";
import { updatePassword } from "@/lib/services/auth-actions";
import { FormAlert } from "./form-alert";
import { initialAuthState, SubmitButton, useFocusFirstError } from "./auth-form-utils";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initialAuthState);
  const formRef = useFocusFirstError(state);
  const t = AUTH_TEXT;

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      {state.status === "error" && state.message && <FormAlert tone="error" title={state.message} />}
      <Input
        id="new-password"
        name="password"
        type="password"
        label={t.fields.newPassword}
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={t.fields.passwordHint(PASSWORD_MIN_LENGTH)}
        error={state.fieldErrors?.password}
      />
      <Input
        id="confirm-password"
        name="confirmPassword"
        type="password"
        label={t.fields.confirmPassword}
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirmPassword}
      />
      <SubmitButton pending={pending}>{t.newPassword.submit}</SubmitButton>
    </form>
  );
}
