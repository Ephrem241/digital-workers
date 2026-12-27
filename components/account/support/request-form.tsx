"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Textarea } from "@/components/admin/form-bits";
import { FormAlert } from "@/components/forms/form-alert";
import { FilePicker } from "@/components/support/file-picker";
import { useTicketForm } from "@/components/support/use-ticket-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, type SelectOption } from "@/components/ui/select";
import { SUPPORT_TEXT } from "@/lib/constants";
import { createMyTicket } from "@/lib/services/support-actions";
import { asCategory, MESSAGE_MAX, SUBJECT_MAX, subjectOf, TICKET_CATEGORIES } from "@/lib/support";

const t = SUPPORT_TEXT.customer.form;

/** The customer's own payments and unlocked workers, to say what the request is about. */
export function RequestForm({ payments, workers }: { payments: readonly SelectOption[]; workers: readonly SelectOption[] }) {
  const [category, setCategory] = useState("");
  const { formRef, files, pending, onSubmit, onChange, formError, errorOf } = useTicketForm((value, extra) =>
    createMyTicket({ category: value("category"), subject: value("subject"), body: value("body"), recordId: value("record"), ...extra }),
  );
  const about = subjectOf(asCategory(category));
  const records = about === "payment" ? payments : about === "worker" ? workers : [];

  return (
    <form ref={formRef} onSubmit={onSubmit} onChange={onChange} noValidate className="flex flex-col gap-5">
      {formError && <FormAlert tone="error" title={formError} />}
      <Select
        id="ticket-category" name="category" label={t.category} requiredMark required placeholder={t.choose} value={category}
        onChange={(event) => setCategory(event.target.value)}
        options={TICKET_CATEGORIES.map((c) => ({ value: c, label: SUPPORT_TEXT.categories[c] }))}
        error={errorOf("category")}
      />
      {about && records.length > 0 && (
        <Select
          key={about} id="ticket-record" name="record" label={about === "payment" ? t.payment : t.worker}
          placeholder={about === "payment" ? t.noPayment : t.noWorker} options={records}
        />
      )}
      <Input
        id="ticket-subject" name="subject" label={t.subject} requiredMark required maxLength={SUBJECT_MAX}
        placeholder={t.subjectPlaceholder} autoComplete="off" error={errorOf("subject")}
      />
      <Textarea
        id="ticket-body" name="body" label={t.message} requiredMark required maxLength={MESSAGE_MAX}
        placeholder={t.messagePlaceholder} hint={t.hint} error={errorOf("body")}
      />
      <FilePicker id="ticket-files" state={files} look="area" disabled={pending} />
      <Button type="submit" fullWidth loading={pending} leadingIcon={<Send aria-hidden="true" />}>
        {pending ? t.pending : t.submit}
      </Button>
    </form>
  );
}
