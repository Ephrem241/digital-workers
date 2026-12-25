"use client";

import { startTransition as mark, useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import type { AdminFormState } from "@/lib/admin";
import { ADMIN_TEXT } from "@/lib/constants";

/**
 * Run a settings action from a button, switch or dialog. Success shows as a
 * toast; an error stays in `state` so it can be shown beside the control.
 */
export function useSettingAction() {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<AdminFormState>({ status: "idle" });

  function run(action: () => Promise<AdminFormState>, onDone?: () => void) {
    startTransition(async () => {
      let result: AdminFormState;
      try {
        result = await action();
      } catch {
        result = { status: "error", message: ADMIN_TEXT.errors.generic };
      }
      mark(() => {
        setState(result);
        if (result.status !== "success") return;
        if (result.message) toast(result.message);
        onDone?.();
      });
    });
  }

  return {
    run,
    pending,
    state,
    error: state.status === "error" ? state.message : undefined,
    clear: () => setState({ status: "idle" }),
  };
}
