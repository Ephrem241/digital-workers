"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { AUTH_TEXT } from "@/lib/constants";
import { requestPasswordReset } from "@/lib/services/auth-actions";
import { FormAlert } from "./form-alert";
import { initialAuthState, SubmitButton, useFocusFirstError } from "./auth-form-utils";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initialAuthState);
  const formRef = useFocusFirstError(state);
  const t = AUTH_TEXT;

  if (state.status === "sent") {
    return (
      <FormAlert tone="success" title={t.forgot.sentTitle}>
        {t.forgot.sentText(state.values?.email ?? "")}
      </FormAlert>
    );
  }

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      {state.status === "error" && state.message && <FormAlert tone="error" title={state.message} />}
      <Input
        id="forgot-email"
        name="email"
        type="email"
        label={t.fields.email}
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <SubmitButton pending={pending}>{t.forgot.submit}</SubmitButton>
    </form>
  );
}
