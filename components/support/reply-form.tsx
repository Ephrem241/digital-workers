"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Send } from "lucide-react";
import { Textarea } from "@/components/admin/form-bits";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { SUPPORT_TEXT } from "@/lib/constants";
import { MESSAGE_MAX, type ReplyInput, type SupportFormState } from "@/lib/support";
import { FilePicker, useFiles } from "./file-picker";

const t = SUPPORT_TEXT.reply;

/**
 * Write in the conversation. The text stays when sending fails and when the
 * page is refreshed by a live update. The key belongs to one message, so
 * sending it again after a lost answer does not send it twice.
 */
export function ReplyForm({
  ticketId,
  send,
  note,
}: {
  ticketId: number;
  send: (input: ReplyInput) => Promise<SupportFormState>;
  note?: string;
}) {
  const files = useFiles();
  const [body, setBody] = useState("");
  const [state, setState] = useState<SupportFormState>({ status: "idle" });
  const [pending, startTransition] = useTransition();
  const key = useRef<string>(null);
  const field = useRef<HTMLFormElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (!body.trim()) {
      setState({ status: "error", message: t.empty, field: "body" });
      field.current?.querySelector("textarea")?.focus();
      return;
    }
    if (!files.ready) return setState({ status: "error", message: t.waitForFiles });
    key.current ??= crypto.randomUUID();
    const input: ReplyInput = { ticketId, body, key: key.current, files: files.ids };
    startTransition(async () => {
      let result: SupportFormState;
      try {
        result = await send(input);
      } catch (error) {
        unstable_rethrow(error);
        result = { status: "error", message: SUPPORT_TEXT.customer.errors.generic };
      }
      startTransition(() => {
        setState(result);
        if (result.status !== "success") return;
        key.current = null;
        setBody("");
        files.clear();
      });
    });
  }

  const bodyError = state.status === "error" && state.field === "body" ? state.message : undefined;
  return (
    <form
      ref={field}
      onSubmit={submit}
      // Other words or files are another message.
      onChange={() => {
        key.current = null;
      }}
      noValidate
      className="flex flex-col gap-3"
    >
      {state.status === "error" && !bodyError && <FormAlert tone="error" title={state.message} />}
      <Textarea
        id="reply"
        label={t.label}
        hint={note}
        placeholder={t.placeholder}
        value={body}
        maxLength={MESSAGE_MAX}
        error={bodyError}
        // Not disabled while sending: that would drop the focus.
        readOnly={pending}
        onChange={(event) => {
          setBody(event.target.value);
          if (state.status !== "idle") setState({ status: "idle" });
        }}
        className="min-h-24"
      />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <FilePicker id="reply-files" state={files} look="button" disabled={pending} />
        <Button type="submit" size="md" loading={pending} leadingIcon={<Send aria-hidden="true" />}>
          {pending ? t.sending : t.send}
        </Button>
      </div>
      <p role="status" className="text-small font-semibold text-green-700 empty:hidden">
        {state.status === "success" ? state.message : ""}
      </p>
    </form>
  );
}
