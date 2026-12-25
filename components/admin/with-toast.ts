import type { AdminFormState } from "@/lib/admin";

type Action = (prev: AdminFormState, formData: FormData) => Promise<AdminFormState>;

/**
 * The same action, showing its success message as a toast. For forms that
 * disappear once they worked, so a message inside them would never be seen.
 */
export function withToast(action: Action, toast: (message: string) => void): Action {
  return async (prev, formData) => {
    const result = await action(prev, formData);
    if (result.status === "success" && result.message) toast(result.message);
    return result;
  };
}
