"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ExternalLink,
  Eye,
  FileText,
  ImageIcon,
  LayoutGrid,
  MapPin,
  Send,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { ChipInput } from "@/components/forms/chip-input";
import { FormAlert } from "@/components/forms/form-alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import {
  AVAILABILITIES,
  parseList,
  santimToEtbInput,
  WORKER_LIMITS,
  type AdminCategory,
  type AdminFormState,
  type AdminWorkerPhoto,
  type WorkerFormValues,
} from "@/lib/admin";
import { publishState, REVIEW_DECISIONS, type ReviewDecision } from "@/lib/admin-workers";
import {
  ADDIS_ABABA_SLUG,
  ADDIS_SUB_CITIES,
  ADMIN_TEXT,
  LANGUAGE_SUGGESTIONS,
  LOCATIONS,
  ROUTES,
} from "@/lib/constants";
import type { PriceRules } from "@/lib/admin-settings";
import { formatEtb } from "@/lib/pricing";
import { changeWorkerPhoto, saveWorker } from "@/lib/services/admin-actions";
import { cn } from "@/lib/utils";
import type { VerificationStatus } from "@/types";
import { Checkbox, FormMessage, initialAdminState, Textarea, useFocusFirstError } from "../form-bits";
import { PublishBadge, VerificationBadge } from "../status-badges";
import { useNewPhotos } from "./new-photos";
import { NewPhotoImage, PhotoCount, PhotoDrop, PhotoTile } from "./photo-fields";
import { AdminPhoto, PrivatePhotos } from "./private-photos";
import { ReviewFields } from "./review-fields";
import { useUnsavedChanges } from "./use-unsaved-changes";

const t = ADMIN_TEXT.form;
const L = WORKER_LIMITS;

const EMPTY: WorkerFormValues = {
  displayName: "",
  profession: "",
  specialization: "",
  categorySlug: "",
  subcategoryId: "",
  location: "",
  yearsExperience: "0",
  bio: "",
  skills: "",
  languages: "",
  availability: "flexible",
  unlockPrice: "50",
  phone: "",
  fullName: "",
  email: "",
  area: "",
  neighborhood: "",
  consent: false,
  isListed: true,
  decision: "pending",
  checks: [],
  note: "",
};

const YEARS = Array.from({ length: L.yearsMax + 1 }, (_, n) => ({
  value: String(n),
  label: ADMIN_TEXT.workers.experience(n),
}));

type PriceLimits = Pick<PriceRules, "defaultSantim" | "minSantim" | "maxSantim">;

/** The worker being edited. Not set on the Add page. */
export type EditedWorker = {
  id: string;
  status: VerificationStatus;
  /** Formatted date, when consent is recorded. */
  consentOn: string | null;
  /** When the worker was first published; null while it never was. */
  firstPublishedAt: string | null;
  photos: readonly AdminWorkerPhoto[];
};

/**
 * The Add page's form. The router keeps a page that was left, with its state,
 * so the form starts empty again once its worker was created.
 */
export function AddWorkerForm({ categories, prices }: { categories: readonly AdminCategory[]; prices: PriceLimits | null }) {
  const [round, setRound] = useState(0);
  const created = useRef(false);
  useLayoutEffect(
    () => () => {
      if (!created.current) return;
      created.current = false;
      setRound((n) => n + 1);
    },
    [],
  );
  return (
    <WorkerForm
      key={round}
      categories={categories}
      prices={prices}
      onCreated={() => {
        created.current = true;
      }}
    />
  );
}

/**
 * Add or edit a worker (spec 0011). It submits with onSubmit instead of a form
 * action, so React does not reset it and everything typed or picked survives
 * an error. On the Add page photos wait in the browser and are uploaded once
 * the worker exists; on the Edit page photo changes save at once. Key the Edit
 * form on the saved values.
 */
export function WorkerForm({
  worker,
  values: given,
  categories,
  prices = null,
  onCreated,
}: {
  worker?: EditedWorker;
  values?: WorkerFormValues;
  categories: readonly AdminCategory[];
  /** The price rules in Settings; null when they could not be read. The database applies them. */
  prices?: PriceLimits | null;
  onCreated?: () => void;
}) {
  const limits = prices ?? { defaultSantim: null, minSantim: L.priceMinSantim, maxSantim: L.priceMaxSantim };
  const values = given ?? {
    ...EMPTY,
    unlockPrice: limits.defaultSantim === null ? EMPTY.unlockPrice : santimToEtbInput(limits.defaultSantim),
  };
  const [category, setCategory] = useState(values.categorySlug);
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<AdminFormState>(initialAdminState);
  const formRef = useFocusFirstError(state);
  const [step, setStep] = useState<"edit" | "saving" | "uploading" | "photos-failed">("edit");
  const [button, setButton] = useState<"draft" | "main">("main");
  const [created, setCreated] = useState<{ id: string; message: string } | null>(null);
  const [consent, setConsent] = useState(values.consent);
  const [listed, setListed] = useState(values.isListed);
  const [decision, setDecision] = useState<ReviewDecision>("pending");
  const [bioLength, setBioLength] = useState(values.bio.length);
  const [specLength, setSpecLength] = useState(values.specialization.length);
  const [city, setCity] = useState(values.location);
  // Saving a published worker as a draft unpublishes it, so it asks first.
  const [unpublishing, setUnpublishing] = useState<FormData | null>(null);
  const fresh = useNewPhotos();
  // Photo changes on the Edit page save at once, so only staged ones count.
  const guard = useUnsavedChanges(formRef, worker ? 0 : fresh.photos.length);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const busy = step !== "edit";
  const err = state.fieldErrors ?? {};
  const status = worker ? worker.status : decision;

  /** Only when the admin is still on this page; they may have moved on while it saved. */
  function open(id: string) {
    guard.release();
    if (here.current) router.push(ROUTES.adminWorker(id));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const draft = submitter instanceof HTMLButtonElement && submitter.value === "draft";
    const data = new FormData(event.currentTarget);
    if (draft) data.delete("isListed");
    if (!worker && fresh.photos.length > 0 && !consent) {
      setState({
        status: "error",
        message: ADMIN_TEXT.errors.fixFields,
        fieldErrors: { consent: ADMIN_TEXT.fieldErrors.photosNeedConsent },
      });
      return;
    }

    if (draft && worker && values.isListed) {
      setUnpublishing(data);
      return;
    }
    await save(data, draft);
  }

  async function save(data: FormData, draft: boolean) {
    setUnpublishing(null);
    setState(initialAdminState);
    setButton(draft ? "draft" : "main");
    setStep("saving");
    const result = await saveWorker(data).catch(() => ({
      status: "error" as const,
      message: ADMIN_TEXT.errors.generic,
      fieldErrors: undefined,
      id: undefined,
    }));
    if (result.status !== "success" || !result.id) {
      setStep("edit");
      setState({ status: "error", message: result.message, fieldErrors: result.fieldErrors });
      return;
    }

    if (worker) {
      setStep("edit");
      toast(t.saved);
      open(result.id);
      return;
    }
    const name = String(data.get("displayName") ?? "").trim();
    const done = { id: result.id, message: draft ? t.draftSaved(name) : t.created(name) };
    // From here the worker exists: whatever happens to the photos, nothing creates it again.
    guard.release();
    setCreated(done);
    onCreated?.();
    await sendPhotos(done);
  }

  async function sendPhotos(done: { id: string; message: string }) {
    setStep("uploading");
    const left = await fresh.upload(done.id, fresh.photos);
    if (left > 0) {
      setStep("photos-failed");
      return;
    }
    toast(done.message);
    open(done.id);
  }

  if (created && step === "photos-failed") {
    return (
      <Card className="flex flex-col gap-5">
        <FormAlert tone="error" title={t.photosFailedTitle}>
          {t.photosFailedText(fresh.photos.length)}
          {fresh.photos[0]?.error && ` ${fresh.photos[0].error}`}
        </FormAlert>
        <ul className="flex flex-wrap gap-4">
          {fresh.photos.map((p, i) => (
            <PhotoTile key={p.key} n={i + 1} isMain={false} error={p.error}>
              <NewPhotoImage url={p.url} n={i + 1} />
            </PhotoTile>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <Button size="md" onClick={() => void sendPhotos(created)}>
            {t.retryPhotos}
          </Button>
          <Button
            variant="outline"
            size="md"
            onClick={() => {
              toast(created.message);
              open(created.id);
            }}
          >
            {t.continue}
          </Button>
        </div>
      </Card>
    );
  }

  const cities = LOCATIONS.map((l) => ({ value: l.label as string, label: l.label as string }));
  // A worker from before the list keeps their city.
  if (values.location && !cities.some((c) => c.value === values.location)) {
    cities.unshift({ value: values.location, label: values.location });
  }
  // An inactive one stays as an option only for the worker who already has it.
  const subcategories = (categories.find((c) => c.slug === category)?.subcategories ?? []).filter(
    (s) => s.isActive || s.id === values.subcategoryId,
  );
  const pendingLabel = step === "uploading" ? t.uploading : t.pending;
  const inAddis = LOCATIONS.find((l) => l.label === city)?.value === ADDIS_ABABA_SLUG;
  const subCities = ADDIS_SUB_CITIES.map((s) => ({ value: s as string, label: s as string }));
  // An Addis Ababa worker saved before the list keeps their area as an option.
  if (values.area && !subCities.some((s) => s.value === values.area)) {
    subCities.unshift({ value: values.area, label: t.subCityOld(values.area) });
  }
  const saveDraftLabel = worker && values.isListed ? t.saveUnpublish : t.saveDraft;

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={busy || undefined}>
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
        {worker && <input type="hidden" name="id" value={worker.id} />}
        <FormMessage state={state} />
        <p className="text-small text-text">{t.requiredNote}</p>

        <div className="grid items-start gap-5 xl:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-5">
            <Section n={1} icon={<ImageIcon />} title={t.sections.photos}>
              {worker ? (
                <SavedPhotos worker={worker} name={values.displayName} fresh={fresh} />
              ) : (
                <StagedPhotos fresh={fresh} consent={consent} disabled={busy} />
              )}
            </Section>

            <Section n={2} icon={<UserRound />} title={t.sections.personal}>
              <div className="grid gap-5 sm:grid-cols-2">
                <Input
                  id="fullName"
                  name="fullName"
                  label={t.fullName}
                  hint={t.privateHint}
                  maxLength={L.fullNameMax}
                  autoComplete="off"
                  defaultValue={values.fullName}
                  error={err.fullName}
                />
                <Input
                  id="displayName"
                  name="displayName"
                  label={t.displayName}
                  requiredMark
                  required
                  hint={t.displayNameHint}
                  maxLength={L.nameMax}
                  autoComplete="off"
                  defaultValue={values.displayName}
                  error={err.displayName}
                />
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  label={t.phone}
                  hint={t.phoneHint}
                  placeholder={t.phonePlaceholder}
                  autoComplete="off"
                  defaultValue={values.phone}
                  error={err.phone}
                />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  label={t.email}
                  hint={t.privateHint}
                  maxLength={L.emailMax}
                  autoComplete="off"
                  defaultValue={values.email}
                  error={err.email}
                />
              </div>
            </Section>

            <Section n={3} icon={<LayoutGrid />} title={t.sections.category}>
              <div className="grid gap-5 sm:grid-cols-2">
                <Select
                  id="categorySlug"
                  name="categorySlug"
                  label={t.category}
                  requiredMark
                  required
                  placeholder={t.categoryPlaceholder}
                  defaultValue={values.categorySlug}
                  options={categories.map((c) => ({
                    value: c.slug,
                    label: c.isActive ? c.name : `${c.name} (${ADMIN_TEXT.settings.categories.inactive})`,
                  }))}
                  onChange={(event) => setCategory(event.target.value)}
                  error={err.categorySlug}
                />
                {subcategories.length > 0 && (
                  <Select
                    // Another category starts without a choice.
                    key={category}
                    id="subcategoryId"
                    name="subcategoryId"
                    label={t.subcategory}
                    hint={t.privateHint}
                    placeholder={t.subcategoryPlaceholder}
                    defaultValue={category === values.categorySlug ? values.subcategoryId : ""}
                    options={subcategories.map((s) => ({
                      value: s.id,
                      label: s.isActive ? s.name : `${s.name} (${ADMIN_TEXT.settings.categories.inactive})`,
                    }))}
                    error={err.subcategoryId}
                  />
                )}
                <Select
                  id="yearsExperience"
                  name="yearsExperience"
                  label={t.yearsExperience}
                  requiredMark
                  required
                  defaultValue={values.yearsExperience}
                  options={YEARS}
                  error={err.yearsExperience}
                />
                <Input
                  id="profession"
                  name="profession"
                  label={t.profession}
                  requiredMark
                  required
                  placeholder={t.professionPlaceholder}
                  maxLength={L.professionMax}
                  autoComplete="off"
                  defaultValue={values.profession}
                  error={err.profession}
                />
                <Input
                  id="specialization"
                  name="specialization"
                  label={t.specialization}
                  hint={t.specializationHint(specLength, L.specializationMax)}
                  placeholder={t.specializationPlaceholder}
                  maxLength={L.specializationMax}
                  autoComplete="off"
                  defaultValue={values.specialization}
                  onChange={(event) => setSpecLength(event.target.value.length)}
                  error={err.specialization}
                />
              </div>
            </Section>

            <Section n={4} icon={<MapPin />} title={t.sections.location}>
              <div className="grid gap-5 sm:grid-cols-2">
                <Select
                  id="location"
                  name="location"
                  label={t.location}
                  requiredMark
                  required
                  placeholder={t.locationPlaceholder}
                  defaultValue={values.location}
                  options={cities}
                  onChange={(event) => setCity(event.target.value)}
                  error={err.location}
                />
                {inAddis ? (
                  <Select
                    key="area-list"
                    id="area"
                    name="area"
                    label={t.area}
                    hint={t.privateHint}
                    placeholder={t.subCityPlaceholder}
                    defaultValue={values.area}
                    options={subCities}
                    error={err.area}
                  />
                ) : (
                  <Input
                    key="area-text"
                    id="area"
                    name="area"
                    label={t.area}
                    hint={t.privateHint}
                    placeholder={t.areaPlaceholder}
                    maxLength={L.areaMax}
                    autoComplete="off"
                    defaultValue={values.area}
                    error={err.area}
                  />
                )}
                <div className="sm:col-span-2">
                  <Input
                    id="neighborhood"
                    name="neighborhood"
                    label={t.neighborhood}
                    hint={t.privateHint}
                    placeholder={t.neighborhoodPlaceholder}
                    maxLength={L.neighborhoodMax}
                    autoComplete="off"
                    defaultValue={values.neighborhood}
                    error={err.neighborhood}
                  />
                </div>
              </div>
            </Section>
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <Section n={5} icon={<BriefcaseBusiness />} title={t.sections.details}>
              <ChipInput
                id="skills"
                name="skills"
                label={t.skills}
                defaultItems={parseList(values.skills)}
                max={L.skillsMax}
                itemMax={L.listItemMax}
                placeholder={t.skillsPlaceholder}
                error={err.skills}
              />
              <ChipInput
                id="languages"
                name="languages"
                label={t.languages}
                defaultItems={parseList(values.languages)}
                max={L.languagesMax}
                itemMax={L.listItemMax}
                placeholder={t.languagesPlaceholder}
                suggestions={LANGUAGE_SUGGESTIONS}
                suggestionsLabel={t.suggestions}
                error={err.languages}
              />
              <Select
                id="availability"
                name="availability"
                label={t.availability}
                requiredMark
                required
                icon={<CalendarDays />}
                defaultValue={values.availability}
                options={AVAILABILITIES.map((a) => ({ value: a, label: ADMIN_TEXT.availability[a] }))}
                error={err.availability}
              />
              <Input
                id="unlockPrice"
                name="unlockPrice"
                label={t.unlockPrice}
                requiredMark
                required
                hint={t.unlockPriceHint(formatEtb(limits.minSantim), formatEtb(limits.maxSantim))}
                inputMode="decimal"
                autoComplete="off"
                icon={<span className="text-small font-bold text-navy">ETB</span>}
                className="pl-14"
                defaultValue={values.unlockPrice}
                error={err.unlockPrice}
              />
              <Textarea
                id="bio"
                name="bio"
                label={t.bio}
                placeholder={t.bioPlaceholder}
                hint={t.bioCount(bioLength, L.bioMax)}
                maxLength={L.bioMax}
                defaultValue={values.bio}
                onChange={(event) => setBioLength(event.target.value.length)}
                error={err.bio}
              />
            </Section>

            <Section n={6} icon={<ShieldCheck />} title={t.sections.verification}>
              {worker ? (
                <div className="flex flex-col gap-2">
                  <p className="flex flex-wrap items-center gap-3 text-small font-semibold text-navy">
                    {t.verificationStatus}
                    <VerificationBadge status={worker.status} />
                  </p>
                  <p className="text-small text-text">
                    {t.verificationEdit}{" "}
                    <Link
                      href={ROUTES.adminWorkerReview(worker.id)}
                      className="font-semibold text-green underline underline-offset-4"
                    >
                      {t.openReview}
                    </Link>
                  </p>
                </div>
              ) : (
                <ReviewFields
                  legend={t.verificationStatus}
                  options={REVIEW_DECISIONS}
                  decision={decision}
                  onDecision={setDecision}
                  errors={err}
                />
              )}
              <Checkbox
                id="consent"
                name="consent"
                label={t.consent}
                hint={
                  worker?.consentOn
                    ? `${t.consentRecorded(worker.consentOn)} ${t.consentOffHint}`
                    : t.consentHint
                }
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                error={err.consent}
              />
              <div className="flex flex-col items-start gap-x-6 gap-y-2 sm:flex-row sm:items-center">
                <span aria-hidden="true" className="text-small font-semibold text-navy">
                  {t.publishingStatus}
                </span>
                <Switch id="publish" label={t.publish} checked={listed} onCheckedChange={setListed} disabled={busy} />
                <PublishBadge
                  state={publishState({ isListed: listed, firstPublishedAt: worker?.firstPublishedAt ?? null })}
                />
                {listed && <input type="hidden" name="isListed" value="on" />}
              </div>
              <p role="status" className="-mt-3 text-small text-muted">
                {publishHint(listed, status)}
              </p>
            </Section>

            <Section n={7} icon={<Send />} title={t.sections.actions}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Button
                  type="submit"
                  value="draft"
                  variant="outline"
                  loading={busy && button === "draft"}
                  leadingIcon={<FileText aria-hidden="true" />}
                >
                  {busy && button === "draft" ? pendingLabel : saveDraftLabel}
                </Button>
                <Button
                  type="submit"
                  value="main"
                  loading={busy && button === "main"}
                  leadingIcon={<Check aria-hidden="true" />}
                >
                  {busy && button === "main" ? pendingLabel : worker ? t.save : t.create}
                </Button>
                {worker ? (
                  <ButtonLink
                    href={ROUTES.adminWorkerPreview(worker.id)}
                    target="_blank"
                    rel="noopener"
                    variant="ghost"
                    leadingIcon={<Eye aria-hidden="true" />}
                    trailingIcon={<ExternalLink aria-hidden="true" />}
                    aria-describedby="preview-hint"
                  >
                    {t.preview}
                    <span className="sr-only"> {t.newTab}</span>
                  </ButtonLink>
                ) : (
                  <Button
                    variant="ghost"
                    disabled
                    leadingIcon={<Eye aria-hidden="true" />}
                    aria-describedby="preview-hint"
                  >
                    {t.preview}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  onClick={() => guard.leave(worker ? ROUTES.adminWorker(worker.id) : ROUTES.adminWorkers)}
                >
                  {t.cancel}
                </Button>
              </div>
              <p id="preview-hint" className="text-small text-muted">
                {worker ? t.previewHint : t.previewNeedsSave}
              </p>
            </Section>
          </div>
        </div>
      </fieldset>
      {unpublishing && (
        <ConfirmDialog
          title={t.unpublishTitle}
          description={t.unpublishText}
          confirmLabel={t.unpublishConfirm}
          onConfirm={() => void save(unpublishing, true)}
          onClose={() => setUnpublishing(null)}
        />
      )}
      {guard.leaving && (
        <ConfirmDialog
          title={t.discardTitle}
          description={t.discardText}
          confirmLabel={t.discard}
          cancelLabel={t.keepEditing}
          danger
          onConfirm={guard.discard}
          onClose={guard.stay}
        />
      )}
    </form>
  );
}

function publishHint(listed: boolean, status: VerificationStatus): string {
  if (!listed) return t.draft;
  if (status === "verified") return t.publishLive;
  return status === "pending" ? t.publishPending : t.publishBlocked;
}

/** A white card with a numbered heading, as in the design. */
function Section({ n, icon, title, children }: { n: number; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card padding="md" role="group" aria-labelledby={`section-${n}`} className="flex flex-col gap-5">
      <h2 id={`section-${n}`} className="flex items-center gap-3 border-b border-border pb-3 text-h4">
        <span aria-hidden="true" className="contents [&_svg]:size-6 [&_svg]:shrink-0 [&_svg]:text-green">
          {icon}
        </span>
        {n}. {title}
      </h2>
      {children}
    </Card>
  );
}

type Fresh = ReturnType<typeof useNewPhotos>;

function Problem({ text }: { text: string | null }) {
  return (
    <p role="alert" className={cn("text-small font-medium text-error", !text && "hidden")}>
      {text}
    </p>
  );
}

const photoGrid = "grid gap-5 sm:grid-cols-[13.5rem_minmax(0,1fr)]";

/** Add page: photos wait here until the worker exists. */
function StagedPhotos({ fresh, consent, disabled }: { fresh: Fresh; consent: boolean; disabled: boolean }) {
  const { photos } = fresh;
  return (
    <>
      <div className={photoGrid}>
        <PhotoDrop
          onFiles={(files) => void fresh.add(files, photos.length)}
          disabled={disabled || photos.length >= L.photosMax}
          busy={fresh.preparing}
          describedBy="photos-note"
        />
        <div className="flex min-w-0 flex-col justify-between gap-4">
          {photos.length > 0 && (
            <ul className="flex flex-wrap gap-4 pt-1.5 pl-1.5">
              {photos.map((p, i) => (
                <PhotoTile
                  key={p.key}
                  n={i + 1}
                  isMain={i === 0}
                  percent={p.percent}
                  disabled={disabled}
                  onMain={() => fresh.makeMain(p.key)}
                  onRemove={() => fresh.remove(p.key)}
                >
                  <NewPhotoImage url={p.url} n={i + 1} />
                </PhotoTile>
              ))}
            </ul>
          )}
          <PhotoCount n={photos.length} />
        </div>
      </div>
      <Problem text={fresh.problem} />
      <p id="photos-note" className="text-small text-muted">
        {consent ? ADMIN_TEXT.photo.publicNote : ADMIN_TEXT.photo.needsConsent}
      </p>
    </>
  );
}

/** Edit page: every change is saved at once, apart from the rest of the form. */
function SavedPhotos({ worker, name, fresh }: { worker: EditedWorker; name: string; fresh: Fresh }) {
  const toast = useToast();
  const p = ADMIN_TEXT.photo;
  const [removing, setRemoving] = useState<{ id: string; n: number } | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const used = worker.photos.length + fresh.photos.length;
  const allowed = worker.consentOn !== null;
  const uploading = fresh.photos.some((photo) => photo.percent !== null);
  const off = working || uploading;

  async function change(photoId: string, what: "main" | "remove") {
    setWorking(true);
    setProblem(null);
    const result = await changeWorkerPhoto(worker.id, photoId, what).catch(() => ({
      status: "error" as const,
      message: ADMIN_TEXT.errors.generic,
    }));
    setWorking(false);
    if (result.status === "success") {
      setRemoving(null);
      toast(result.message ?? p.mainSaved);
    } else {
      setProblem(result.message ?? ADMIN_TEXT.errors.generic);
    }
  }

  async function send(list: Parameters<Fresh["upload"]>[1]) {
    if (list.length > 0 && (await fresh.upload(worker.id, list)) === 0) toast(p.uploaded);
  }

  return (
    <PrivatePhotos photoIds={worker.photos.map((photo) => photo.id)}>
      <div className={photoGrid}>
        <PhotoDrop
          onFiles={(files) => void fresh.add(files, used).then(send)}
          disabled={!allowed || off || used >= L.photosMax}
          busy={fresh.preparing}
          describedBy="photos-note"
        />
        {used > 0 ? (
          <ul className="flex min-w-0 flex-wrap gap-4 pt-1.5 pl-1.5">
            {worker.photos.map((photo, i) => (
              <PhotoTile
                key={photo.id}
                n={i + 1}
                isMain={photo.isMain}
                disabled={off}
                onMain={() => void change(photo.id, "main")}
                onRemove={() => {
                  setProblem(null);
                  setRemoving({ id: photo.id, n: i + 1 });
                }}
              >
                <AdminPhoto
                  name={name}
                  alt={p.alt(name, i + 1)}
                  photoId={photo.id}
                  sizes="112px"
                  className="size-full rounded-control text-h3"
                />
              </PhotoTile>
            ))}
            {fresh.photos.map((photo, i) => {
              const n = worker.photos.length + i + 1;
              return (
                <PhotoTile
                  key={photo.key}
                  n={n}
                  isMain={false}
                  percent={photo.percent}
                  error={photo.error}
                  disabled={off}
                  onRemove={() => fresh.remove(photo.key)}
                  onRetry={() => void send([photo])}
                >
                  <NewPhotoImage url={photo.url} n={n} />
                </PhotoTile>
              );
            })}
          </ul>
        ) : (
          <p className="self-center text-small text-muted">{p.none}</p>
        )}
      </div>
      <Problem text={(removing ? null : problem) ?? fresh.problem ?? fresh.photos.find((f) => f.error)?.error ?? null} />
      <p id="photos-note" className="text-small text-muted">
        {allowed ? `${p.savedAtOnce} ${p.publicNote}` : p.needsConsentSaved}
      </p>
      {removing && (
        <ConfirmDialog
          title={p.removeTitle}
          description={p.removeText}
          confirmLabel={p.removeConfirm}
          danger
          pending={working}
          error={problem ?? undefined}
          onConfirm={() => void change(removing.id, "remove")}
          onClose={() => {
            setProblem(null);
            setRemoving(null);
          }}
        />
      )}
    </PrivatePhotos>
  );
}
