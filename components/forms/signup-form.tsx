"use client";

import { MailCheck } from "lucide-react";
import { useActionState } from "react";
import { IconCircle } from "@/components/ui/icon-circle";
import { Input } from "@/components/ui/input";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth";
import { AUTH_TEXT } from "@/lib/constants";
import { signUp } from "@/lib/services/auth-actions";
import { FormAlert } from "./form-alert";
import { initialAuthState, SubmitButton, useFocusFirstError } from "./auth-form-utils";

export function SignupForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signUp, initialAuthState);
  const formRef = useFocusFirstError(state);
  const t = AUTH_TEXT;

  if (state.status === "sent") {
    return <CheckEmail email={state.values?.email ?? ""} />;
  }

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="next" value={next} />
      {state.status === "error" && state.message && <FormAlert tone="error" title={state.message} />}

      <Input
        id="signup-name"
        name="fullName"
        label={t.fields.fullName}
        autoComplete="name"
        required
        maxLength={80}
        defaultValue={state.values?.fullName}
        error={state.fieldErrors?.fullName}
      />
      <Input
        id="signup-email"
        name="email"
        type="email"
        label={t.fields.email}
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <Input
        id="signup-password"
        name="password"
        type="password"
        label={t.fields.password}
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={t.fields.passwordHint(PASSWORD_MIN_LENGTH)}
        error={state.fieldErrors?.password}
      />

      <SubmitButton pending={pending}>{t.signup.submit}</SubmitButton>
      <p className="text-caption text-muted">{t.signup.terms}</p>
    </form>
  );
}

function CheckEmail({ email }: { email: string }) {
  const t = AUTH_TEXT.signup;
  return (
    <div role="status" className="flex flex-col items-center gap-4 text-center">
      <IconCircle size="lg">
        <MailCheck />
      </IconCircle>
      <h2 className="text-h4">{t.checkEmailTitle}</h2>
      <p className="text-muted">{t.checkEmailText(email)}</p>
      <p className="text-small text-muted">{t.checkEmailHint}</p>
    </div>
  );
}
