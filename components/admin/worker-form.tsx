"use client";

import { useActionState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  AVAILABILITIES,
  VERIFICATION_STATUSES,
  WORKER_LIMITS,
  type AdminCategory,
  type WorkerFormValues,
} from "@/lib/admin";
import { ADMIN_TEXT } from "@/lib/constants";
import { saveWorker } from "@/lib/services/admin-actions";
import { Checkbox, FormMessage, initialAdminState, SubmitButton, Textarea, useFocusFirstError } from "./form-bits";

const EMPTY: WorkerFormValues = {
  displayName: "",
  profession: "",
  categorySlug: "",
  location: "",
  yearsExperience: "0",
  bio: "",
  skills: "",
  languages: "",
  availability: "flexible",
  verificationStatus: "pending",
  unlockPrice: "50",
  phone: "",
  consent: false,
  isListed: false,
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 text-h4 text-navy">{title}</legend>
        {children}
      </fieldset>
    </Card>
  );
}

/**
 * Create (no workerId) or edit a worker. After an error the submitted values
 * come back from the action and are shown again. `key` the component on the
 * worker's updatedAt so the form shows the saved values after a change.
 */
export function WorkerForm({
  workerId,
  values = EMPTY,
  categories,
  consentRecordedOn,
}: {
  workerId?: string;
  values?: WorkerFormValues;
  categories: readonly AdminCategory[];
  /** Formatted date the consent was recorded, when it was. */
  consentRecordedOn?: string;
}) {
  const [state, action, pending] = useActionState(saveWorker, initialAdminState);
  const formRef = useFocusFirstError(state);
  const t = ADMIN_TEXT.form;
  const err = state.fieldErrors ?? {};
  const L = WORKER_LIMITS;
  // After an error, show what was submitted. React resets a form once its
  // action finishes, so the form is re-mounted with these as its defaults.
  const shown = state.status === "error" && state.values ? (state.values as WorkerFormValues) : values;
  const formKey = state.status === "error" && state.values ? JSON.stringify(state.values) : "saved";

  return (
    <form key={formKey} ref={formRef} action={action} noValidate className="flex flex-col gap-6">
      {workerId && <input type="hidden" name="id" value={workerId} />}
      <FormMessage state={state} />

      <Section title={t.sections.profile}>
        <Input
          id="displayName"
          name="displayName"
          label={t.displayName}
          hint={t.displayNameHint}
          required
          maxLength={L.nameMax}
          autoComplete="off"
          defaultValue={shown.displayName}
          error={err.displayName}
        />
        <div className="grid gap-5 md:grid-cols-2">
          <Input
            id="profession"
            name="profession"
            label={t.profession}
            placeholder={t.professionPlaceholder}
            required
            maxLength={L.professionMax}
            defaultValue={shown.profession}
            error={err.profession}
          />
          <Select
            id="categorySlug"
            name="categorySlug"
            label={t.category}
            placeholder={t.categoryPlaceholder}
            required
            defaultValue={shown.categorySlug}
            options={categories.map((c) => ({
              value: c.slug,
              label: c.isActive ? c.name : `${c.name} (${ADMIN_TEXT.categories.inactive})`,
            }))}
            error={err.categorySlug}
          />
          <Input
            id="location"
            name="location"
            label={t.location}
            placeholder={t.locationPlaceholder}
            required
            maxLength={L.locationMax}
            defaultValue={shown.location}
            error={err.location}
          />
          <Input
            id="yearsExperience"
            name="yearsExperience"
            label={t.yearsExperience}
            type="number"
            inputMode="numeric"
            min={0}
            max={L.yearsMax}
            step={1}
            defaultValue={shown.yearsExperience}
            error={err.yearsExperience}
          />
        </div>
      </Section>

      <Section title={t.sections.details}>
        <Textarea
          id="bio"
          name="bio"
          label={t.bio}
          hint={t.bioHint}
          maxLength={L.bioMax}
          defaultValue={shown.bio}
          error={err.bio}
        />
        <div className="grid gap-5 md:grid-cols-2">
          <Input id="skills" name="skills" label={t.skills} hint={t.skillsHint} defaultValue={shown.skills} error={err.skills} />
          <Input
            id="languages"
            name="languages"
            label={t.languages}
            hint={t.languagesHint}
            defaultValue={shown.languages}
            error={err.languages}
          />
          <Select
            id="availability"
            name="availability"
            label={t.availability}
            defaultValue={shown.availability}
            options={AVAILABILITIES.map((a) => ({ value: a, label: ADMIN_TEXT.availability[a] }))}
            error={err.availability}
          />
          <div className="flex flex-col gap-1.5">
            <Select
              id="verificationStatus"
              name="verificationStatus"
              label={t.verificationStatus}
              defaultValue={shown.verificationStatus}
              options={VERIFICATION_STATUSES.map((s) => ({ value: s, label: ADMIN_TEXT.verification[s] }))}
              error={err.verificationStatus}
            />
            <p className="text-small text-muted">{t.verificationHint}</p>
          </div>
        </div>
      </Section>

      <Section title={t.sections.contact}>
        <Input
          id="phone"
          name="phone"
          type="tel"
          label={t.phone}
          hint={t.phoneHint}
          autoComplete="off"
          inputMode="tel"
          placeholder="+251911234567"
          defaultValue={shown.phone}
          error={err.phone}
        />
      </Section>

      <Section title={t.sections.listing}>
        <Input
          id="unlockPrice"
          name="unlockPrice"
          label={t.unlockPrice}
          hint={t.unlockPriceHint}
          inputMode="decimal"
          required
          defaultValue={shown.unlockPrice}
          error={err.unlockPrice}
          className="max-w-60"
        />
        <Checkbox
          id="consent"
          name="consent"
          label={t.consent}
          hint={consentRecordedOn ? `${t.consentRecorded(consentRecordedOn)} ${t.consentHint}` : t.consentHint}
          defaultChecked={shown.consent}
        />
        <Checkbox
          id="isListed"
          name="isListed"
          label={t.isListed}
          hint={t.isListedHint}
          defaultChecked={shown.isListed}
          error={err.isListed}
        />
      </Section>

      <div className="flex justify-end">
        <SubmitButton pending={pending} pendingLabel={t.pending} size="lg" className="w-full sm:w-auto">
          {workerId ? t.save : t.create}
        </SubmitButton>
      </div>
    </form>
  );
}
