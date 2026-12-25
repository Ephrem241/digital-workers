"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { FormMessage } from "@/components/admin/form-bits";
import { useUnsavedChanges } from "@/components/admin/workers/use-unsaved-changes";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { AdminFormState } from "@/lib/admin";
import { formSnapshot } from "@/lib/admin-workers";
import { ADMIN_TEXT } from "@/lib/constants";
import { useSettingAction } from "./use-setting-action";

const t = ADMIN_TEXT.settings.save;

type Props = {
  /** The version the values came from. Sent back, so an old page cannot overwrite a newer change. */
  version: number;
  /** The section's heading: names the form, and gets the focus after a save. */
  titleId: string;
  action: (formData: FormData) => Promise<AdminFormState>;
  /** Ask this before saving. */
  confirm?: { title: string; text: string };
  /** The fields, given the error text by field name. */
  children: (errors: Record<string, string>) => ReactNode;
};

/**
 * A settings form that stays on the page. The save bar shows only while
 * something changed, and leaving asks first. Saving or discarding starts the
 * form again from the saved values.
 */
export function SettingsForm(props: Props) {
  const [round, setRound] = useState(0);
  return <Fields key={`${props.version}-${round}`} {...props} onReset={() => setRound((r) => r + 1)} />;
}

function Fields({ version, titleId, action, confirm, children, onReset }: Props & { onReset: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const start = useRef("");
  const [changed, setChanged] = useState(false);
  const [asking, setAsking] = useState(false);
  const { run, pending, state } = useSettingAction();
  const guard = useUnsavedChanges(formRef, 0);
  const text = ADMIN_TEXT.form;

  const read = () => (formRef.current ? formSnapshot(new FormData(formRef.current)) : "");
  useEffect(() => {
    start.current = read();
  }, []);
  useEffect(() => {
    if (state.status !== "error") return;
    const form = formRef.current;
    (form?.querySelector<HTMLElement>("[aria-invalid='true']") ?? form?.querySelector<HTMLElement>("[role='alert']"))?.focus();
  }, [state]);

  function save() {
    const form = formRef.current;
    if (!form) return;
    setAsking(false);
    const data = new FormData(form);
    run(
      () => action(data),
      () => {
        guard.release();
        // The bar with the focused button goes away: keep keyboard users in this section.
        const section = document.getElementById(titleId)?.closest<HTMLElement>("[role='region']");
        if (section) {
          section.tabIndex = -1;
          section.focus({ preventScroll: true });
        }
        onReset();
      },
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !changed) return;
    if (confirm) setAsking(true);
    else save();
  }

  return (
    <form
      ref={formRef}
      noValidate
      aria-labelledby={titleId}
      onInput={() => setChanged(read() !== start.current)}
      onSubmit={submit}
      className="flex flex-col gap-5"
    >
      <input type="hidden" name="version" value={version} />
      {children(state.fieldErrors ?? {})}
      {state.status === "error" && <FormMessage state={state} />}
      {changed && (
        <div
          role="group"
          aria-label={t.label}
          className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface p-3 shadow-card-hover sm:pl-5"
        >
          <p className="text-small font-semibold text-navy">{t.unsaved}</p>
          <div className="flex flex-1 justify-end gap-2">
            <Button variant="ghost" size="md" disabled={pending} onClick={onReset}>
              {t.discard}
            </Button>
            <Button type="submit" size="md" loading={pending}>
              {t.save}
            </Button>
          </div>
        </div>
      )}
      {asking && confirm && (
        <ConfirmDialog
          title={confirm.title}
          description={confirm.text}
          confirmLabel={t.save}
          onConfirm={save}
          onClose={() => setAsking(false)}
        />
      )}
      {guard.leaving && (
        <ConfirmDialog
          title={text.discardTitle}
          description={text.discardText}
          confirmLabel={text.discard}
          cancelLabel={text.keepEditing}
          danger
          onConfirm={guard.discard}
          onClose={guard.stay}
        />
      )}
    </form>
  );
}
