"use server";

import { redirect } from "next/navigation";
import { hasErrors, validateFullName } from "@/lib/auth";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";
import { getSignedInUserId } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase/server";
import type { AuthFormState } from "@/types";

/**
 * Change the signed-in customer's display name. The database decides what is
 * allowed: RLS limits the update to the customer's own profile row, and the
 * column grant allows only full_name, so the role can never change here.
 */
export async function updateFullName(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const { fullName, errors } = validateFullName({ fullName: formData.get("fullName") });
  if (hasErrors(errors)) {
    return {
      status: "error",
      message: AUTH_TEXT.errors.fixFields,
      fieldErrors: { fullName: errors.fullName && AUTH_TEXT.fieldErrors[errors.fullName] },
      values: { fullName },
    };
  }

  const userId = await getSignedInUserId();
  if (!userId) redirect(ROUTES.loginThen(ROUTES.accountProfile));

  const supabase = await createClient();
  if (!supabase) return { status: "error", message: AUTH_TEXT.unavailableTitle };

  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: fullName })
    .eq("id", userId)
    .select("id");
  if (error || !data?.length) {
    return { status: "error", message: AUTH_TEXT.errors.generic, values: { fullName } };
  }

  redirect(`${ROUTES.accountProfile}?updated=name`);
}
