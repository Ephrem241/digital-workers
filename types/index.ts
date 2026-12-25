export type VerificationStatus = "pending" | "verified" | "rejected" | "suspended";

/** A worker category. Stored in the database and managed by admins. */
export type Category = {
  slug: string;
  name: string;
  /** R2 key of an icon an admin uploaded. Without one the built-in icon shows. */
  iconKey?: string | null;
};

/**
 * Public worker data for cards. Deliberately has no phone field: phone numbers
 * live in a separate, purchase-gated table and never reach public pages.
 */
export type WorkerSummary = {
  id: string;
  displayName: string;
  profession: string;
  /** A narrower focus within the profession, for example "Newborn care". */
  specialization?: string | null;
  /** Slug of the worker's category (see Category). */
  categorySlug: string;
  /** Display name of the location, for example "Addis Ababa". */
  location: string;
  /** Location slug used in filters, for example "addis-ababa". */
  locationSlug: string;
  yearsExperience: number;
  availability: Availability;
  verificationStatus: VerificationStatus;
  /** Display only; the amount charged is decided on the server. */
  unlockPriceSantim: number;
  photoUrl: string | null;
  /** True for development demo records. */
  isDemo: boolean;
};

export type Availability = "full-time" | "part-time" | "live-in" | "flexible";

/**
 * Public worker profile: the card summary plus the details shown on
 * /workers/[id]. Like WorkerSummary it has no phone field.
 */
export type WorkerProfile = WorkerSummary & {
  bio: string;
  skills: readonly string[];
  languages: readonly string[];
};

export type Testimonial = {
  id: string;
  quote: string;
  author: string;
  /** Customer photo, only with their permission. Null shows initials. */
  photoUrl: string | null;
  /** 1–5 stars as given by the customer, or null when they gave none. */
  rating: number | null;
  isDemo: boolean;
};

/** The signed-in customer, as much as pages need. Never includes tokens. */
export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  /** ISO date the account was created. */
  createdAt: string | null;
};

/** Result of an auth form submission, returned by a Server Action. */
export type AuthFormState = {
  status: "idle" | "error" | "sent";
  /** Form-level message (already user-facing text). */
  message?: string;
  /** Per-field messages (already user-facing text). */
  fieldErrors?: Partial<Record<"fullName" | "email" | "password" | "confirmPassword", string>>;
  /** Non-secret values to put back into the form after an error. */
  values?: { fullName?: string; email?: string };
};
