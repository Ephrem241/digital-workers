"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { SUPPORT_TEXT } from "@/lib/constants";
import type { SupportFormState } from "@/lib/support";
import { useFiles } from "./file-picker";

/**
 * State of a form that opens a ticket. The fields stay filled in when it
 * fails. The key belongs to one request, so sending it again after a lost
 * answer opens one ticket; a change makes it another request.
 */
export function useTicketForm(send: (value: (name: string) => string, extra: { key: string; files: string[] }) => Promise<SupportFormState>) {
  const files = useFiles();
  const [state, setState] = useState<SupportFormState>({ status: "idle" });
  const [pending, startTransition] = useTransition();
  const key = useRef<string>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status !== "error") return;
    const form = formRef.current;
    (form?.querySelector<HTMLElement>("[aria-invalid='true']") ?? form?.querySelector<HTMLElement>("[role='alert']"))?.focus();
  }, [state]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!files.ready) return setState({ status: "error", message: SUPPORT_TEXT.reply.waitForFiles });
    const data = new FormData(event.currentTarget);
    const extra = { key: (key.current ??= crypto.randomUUID()), files: files.ids };
    startTransition(async () => {
      let result: SupportFormState | undefined;
      try {
        // A request that was accepted opens the new ticket.
        result = await send((name) => String(data.get(name) ?? ""), extra);
      } catch (error) {
        unstable_rethrow(error);
        result = { status: "error", message: SUPPORT_TEXT.customer.errors.generic };
      }
      startTransition(() => setState(result ?? { status: "idle" }));
    });
  }

  return {
    formRef,
    files,
    pending,
    onSubmit,
    onChange: () => {
      key.current = null;
    },
    /** A problem that belongs to no field. */
    formError: state.status === "error" && !state.field ? state.message : undefined,
    errorOf: (field: SupportFormState["field"]) => (state.status === "error" && state.field === field ? state.message : undefined),
  };
}
