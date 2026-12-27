/**
 * DEMO DATA for UI development only.
 *
 * - Every record is marked `isDemo: true`.
 * - No phone numbers, ever.
 * - Never rendered in production: services return it only when
 *   isDemoContentEnabled() is true.
 * - Workers: used only when Supabase is not configured (local development
 *   without a database). With Supabase configured, pages show real workers.
 * - Testimonials: still demo in development until real, permitted quotes exist.
 */
import {
  NOTIFICATION_RULES,
  notificationFromRow,
  type AdminNotification,
  type NotificationDetail,
  type NotificationOverview,
  type NotificationPreferences,
  type NotificationRow,
} from "./admin-notifications.ts";
import type {
  AdminPaymentDetail,
  AdminPaymentListItem,
  PaymentAnalytics,
  PaymentHistory,
  PaymentProvider,
} from "./admin-payments.ts";
import type { AdminCategory, AdminWorkerDetail, AdminWorkerListItem } from "./admin.ts";
import type { AdminPermission } from "./admin-access.ts";
import {
  NO_REPORT_FILTERS,
  type PaymentLine,
  type Report,
  type ReportExport,
  type ReportFilterOptions,
  type ReportType,
  type WorkerLine,
} from "./admin-reports.ts";
import type { ActivityEvent } from "./admin-activity.ts";
import { auditEventFromRow, type AuditDetail, type AuditEvent, type AuditOverview, type AuditRow } from "./admin-audit.ts";
import type {
  AdminPerson,
  AdminSettings,
  PriceChange,
  ProviderStatus,
  ServerCheck,
  SettingsCategory,
  SignInState,
  SystemStatus,
} from "./admin-settings.ts";
import { DEFAULT_PUBLIC_SETTINGS } from "./public-settings.ts";
import { addDays, daysInPeriod, type AdminDashboard, type Figure, type Period } from "./admin-dashboard.ts";
import type { WorkerCounts, WorkerHistoryEntry, WorkerLocation } from "./admin-workers.ts";
import type { PurchaseDetail } from "./account.ts";
import type {
  AdminTicket,
  MyTicket,
  MyTicketDetail,
  SupportOverview,
  TicketCategory,
  TicketFile,
  TicketHandler,
  TicketListItem,
  TicketMessage,
  TicketPayment,
  TicketPriority,
  TicketStatus,
} from "./support.ts";
import type { Checkout, CheckoutWorker, PaymentMethod } from "./checkout.ts";
import type { Availability, Testimonial, WorkerProfile, WorkerSummary } from "@/types";

/** Demo content is allowed in development and tests, never in production. */
export function isDemoContentEnabled(nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
  return nodeEnv !== "production";
}

type DemoWorkerInput = Omit<WorkerSummary, "isDemo" | "photoUrl" | "availability">;

function demo(w: DemoWorkerInput): DemoWorkerInput {
  return w;
}

/** Card fields of each demo worker; availability is added from the details below. */
const DEMO_WORKER_INPUTS: readonly DemoWorkerInput[] = [
  demo({
    id: "demo-mekdes-t",
    displayName: "Mekdes T.",
    profession: "Nanny",
    categorySlug: "nannies",
    location: "Addis Ababa",
    locationSlug: "addis-ababa",
    yearsExperience: 4,
    verificationStatus: "verified",
    unlockPriceSantim: 5000,
  }),
  demo({
    id: "demo-abebe-k",
    displayName: "Abebe K.",
    profession: "Delivery Worker",
    categorySlug: "delivery-workers",
    location: "Addis Ababa",
    locationSlug: "addis-ababa",
    yearsExperience: 5,
    verificationStatus: "verified",
    unlockPriceSantim: 5000,
  }),
  demo({
    id: "demo-selam-a",
    displayName: "Selam A.",
    profession: "Houseworker",
    categorySlug: "houseworkers",
    location: "Adama",
    locationSlug: "adama",
    yearsExperience: 6,
    verificationStatus: "verified",
    unlockPriceSantim: 5000,
  }),
  demo({
    id: "demo-daniel-m",
    displayName: "Daniel M.",
    profession: "Driver",
    categorySlug: "drivers",
    location: "Hawassa",
    locationSlug: "hawassa",
    yearsExperience: 7,
    verificationStatus: "pending",
    unlockPriceSantim: 7500,
  }),
  demo({
    id: "demo-tigist-b",
    displayName: "Tigist B.",
    profession: "Chef",
    categorySlug: "chefs",
    location: "Addis Ababa",
    locationSlug: "addis-ababa",
    yearsExperience: 9,
    verificationStatus: "verified",
    unlockPriceSantim: 10000,
  }),
  demo({
    id: "demo-henok-g",
    displayName: "Henok G.",
    profession: "Math Tutor",
    categorySlug: "tutors",
    location: "Bahir Dar",
    locationSlug: "bahir-dar",
    yearsExperience: 3,
    verificationStatus: "verified",
    unlockPriceSantim: 6000,
  }),
  demo({
    id: "demo-almaz-w",
    displayName: "Almaz W.",
    profession: "Caregiver",
    categorySlug: "caregivers",
    location: "Dire Dawa",
    locationSlug: "dire-dawa",
    yearsExperience: 11,
    verificationStatus: "verified",
    unlockPriceSantim: 8000,
  }),
  demo({
    id: "demo-yared-s",
    displayName: "Yared S.",
    profession: "Electrician",
    categorySlug: "other-professionals",
    location: "Addis Ababa",
    locationSlug: "addis-ababa",
    yearsExperience: 8,
    verificationStatus: "pending",
    unlockPriceSantim: 7000,
  }),
  demo({
    id: "demo-hiwot-d",
    displayName: "Hiwot D.",
    profession: "Nanny",
    categorySlug: "nannies",
    location: "Gondar",
    locationSlug: "gondar",
    yearsExperience: 2,
    verificationStatus: "verified",
    unlockPriceSantim: 4500,
  }),
  demo({
    id: "demo-samuel-f",
    displayName: "Samuel F.",
    profession: "Driver",
    categorySlug: "drivers",
    location: "Addis Ababa",
    locationSlug: "addis-ababa",
    yearsExperience: 12,
    verificationStatus: "verified",
    unlockPriceSantim: 7500,
  }),
  demo({
    id: "demo-meron-h",
    displayName: "Meron H.",
    profession: "English Tutor",
    categorySlug: "tutors",
    location: "Mekelle",
    locationSlug: "mekelle",
    yearsExperience: 5,
    verificationStatus: "verified",
    unlockPriceSantim: 6000,
  }),
  demo({
    id: "demo-kebede-l",
    displayName: "Kebede L.",
    profession: "Delivery Worker",
    categorySlug: "delivery-workers",
    location: "Hawassa",
    locationSlug: "hawassa",
    yearsExperience: 1,
    verificationStatus: "pending",
    unlockPriceSantim: 4000,
  }),
  demo({
    id: "demo-ruth-n",
    displayName: "Ruth N.",
    profession: "Houseworker",
    categorySlug: "houseworkers",
    location: "Addis Ababa",
    locationSlug: "addis-ababa",
    yearsExperience: 3,
    verificationStatus: "verified",
    unlockPriceSantim: 5000,
  }),
  demo({
    id: "demo-dawit-y",
    displayName: "Dawit Y.",
    profession: "Chef",
    categorySlug: "chefs",
    location: "Bahir Dar",
    locationSlug: "bahir-dar",
    yearsExperience: 6,
    verificationStatus: "verified",
    unlockPriceSantim: 9000,
  }),
];

type DemoWorkerDetails = Omit<WorkerProfile, keyof WorkerSummary> & { availability: Availability };

/** Profile details for each demo worker, keyed by id. No contact details. */
const DEMO_WORKER_DETAILS: Record<string, DemoWorkerDetails> = {
  "demo-mekdes-t": {
    bio: "Caring nanny with four years of experience looking after babies and young children. Comfortable with feeding routines, nap schedules and early learning activities.",
    skills: ["Infant care", "Meal preparation", "Early learning activities", "First aid trained"],
    languages: ["Amharic", "English"],
    availability: "full-time",
  },
  "demo-abebe-k": {
    bio: "Delivery worker with his own motorbike, covering most of Addis Ababa. Known for careful handling and on-time deliveries for shops and households.",
    skills: ["Motorbike delivery", "Parcel handling", "Route planning"],
    languages: ["Amharic", "Afaan Oromo"],
    availability: "flexible",
  },
  "demo-selam-a": {
    bio: "Houseworker with six years of experience in family homes. Organised and thorough, with experience in cleaning, laundry and everyday cooking.",
    skills: ["Cleaning", "Laundry and ironing", "Everyday cooking", "Home organisation"],
    languages: ["Amharic", "Afaan Oromo"],
    availability: "live-in",
  },
  "demo-daniel-m": {
    bio: "Driver with seven years of experience driving for families and small businesses. Holds a driving licence and knows the Hawassa area well.",
    skills: ["Family driving", "Long-distance trips", "Basic vehicle maintenance"],
    languages: ["Amharic", "Sidaamu Afoo"],
    availability: "full-time",
  },
  "demo-tigist-b": {
    bio: "Chef with nine years of experience in restaurants and private homes. Prepares Ethiopian and international dishes and can cater small events.",
    skills: ["Ethiopian cuisine", "International dishes", "Event catering", "Menu planning"],
    languages: ["Amharic", "English"],
    availability: "part-time",
  },
  "demo-henok-g": {
    bio: "Mathematics tutor for primary and secondary students. Helps students prepare for national exams with clear explanations and regular practice.",
    skills: ["Mathematics", "Exam preparation", "Grades 5 to 12"],
    languages: ["Amharic", "English"],
    availability: "part-time",
  },
  "demo-almaz-w": {
    bio: "Caregiver with eleven years of experience supporting elderly people at home. Patient and attentive, with experience in daily care and medication reminders.",
    skills: ["Elderly care", "Mobility support", "Medication reminders", "Companionship"],
    languages: ["Amharic", "Afaan Oromo", "Somali"],
    availability: "live-in",
  },
  "demo-yared-s": {
    bio: "Electrician with eight years of experience in residential wiring, repairs and installations for homes and small offices.",
    skills: ["Residential wiring", "Repairs", "Lighting installation", "Safety checks"],
    languages: ["Amharic", "English"],
    availability: "flexible",
  },
  "demo-hiwot-d": {
    bio: "Friendly nanny with two years of experience caring for toddlers. Enjoys reading, play-based learning and keeping a calm daily routine.",
    skills: ["Toddler care", "Play-based learning", "Light housekeeping"],
    languages: ["Amharic"],
    availability: "full-time",
  },
  "demo-samuel-f": {
    bio: "Experienced driver with twelve years on the road, including school runs, airport pickups and company transport in Addis Ababa.",
    skills: ["School runs", "Airport transfers", "Company transport", "Defensive driving"],
    languages: ["Amharic", "English"],
    availability: "full-time",
  },
  "demo-meron-h": {
    bio: "English tutor helping students build reading, writing and speaking confidence. Also supports adults preparing for job interviews.",
    skills: ["English grammar", "Speaking practice", "Essay writing"],
    languages: ["Tigrinya", "Amharic", "English"],
    availability: "part-time",
  },
  "demo-kebede-l": {
    bio: "Delivery worker starting out in Hawassa, available for local deliveries and errands on foot or by bicycle.",
    skills: ["Local deliveries", "Errands", "Bicycle delivery"],
    languages: ["Amharic", "Sidaamu Afoo"],
    availability: "flexible",
  },
  "demo-ruth-n": {
    bio: "Reliable houseworker with three years of experience. Keeps homes clean and tidy and helps with shopping and simple meals.",
    skills: ["Cleaning", "Shopping", "Simple meals"],
    languages: ["Amharic"],
    availability: "part-time",
  },
  "demo-dawit-y": {
    bio: "Chef specialising in traditional Ethiopian dishes, with six years of experience in hotel kitchens in Bahir Dar.",
    skills: ["Traditional dishes", "Hotel kitchens", "Food safety"],
    languages: ["Amharic", "English"],
    availability: "full-time",
  },
};

/** Demo workers with their profile details. */
export const DEMO_WORKER_PROFILES: readonly WorkerProfile[] = DEMO_WORKER_INPUTS.map((w) => {
  const details = DEMO_WORKER_DETAILS[w.id];
  if (!details) throw new Error(`Missing demo profile details for ${w.id}`);
  return { ...w, ...details, photoUrl: null, isDemo: true };
});

/** Demo worker cards (the profiles without the profile-only details). */
export const DEMO_WORKERS: readonly WorkerSummary[] = DEMO_WORKER_INPUTS.map((w) => ({
  ...w,
  availability: DEMO_WORKER_DETAILS[w.id].availability,
  photoUrl: null,
  isDemo: true,
}));

/*
 * Demo testimonials: invented quotes and ratings, shown only in development
 * and always marked as demo. Photos are Unsplash stock models (Unsplash
 * License), credited in supabase/seed/README.md; not real customers.
 */
export const DEMO_TESTIMONIALS: readonly Testimonial[] = [
  {
    id: "demo-t1",
    quote: "Digital Workers helped me find a reliable nanny for my child. The process was easy.",
    author: "Fitsum A.",
    photoUrl: "/images/demo/testimonial-fitsum-a.jpg",
    rating: 5,
    isDemo: true,
  },
  {
    id: "demo-t2",
    quote: "I found a driver quickly and could see his experience before paying for the contact.",
    author: "Daniel K.",
    photoUrl: "/images/demo/testimonial-daniel-k.jpg",
    rating: 5,
    isDemo: true,
  },
  {
    id: "demo-t3",
    quote: "Simple and clear. I only paid for the one contact I needed.",
    author: "Selam D.",
    photoUrl: "/images/demo/testimonial-selam-d.jpg",
    rating: 5,
    isDemo: true,
  },
];

/**
 * Sample content for the design system board (/design-system, development
 * only, spec 0001). Copied from the showcase image. Demo only: the "10K+"
 * figure is not a real count and must never be shown on a public page.
 */
export const DEMO_SHOWCASE = {
  isDemo: true,
  worker: {
    id: "demo-selam-a",
    displayName: "Selam A.",
    profession: "Houseworker",
    categorySlug: "houseworkers",
    location: "Addis Ababa",
    locationSlug: "addis-ababa",
    yearsExperience: 6,
    availability: "live-in",
    verificationStatus: "verified",
    unlockPriceSantim: 5000,
    // Unsplash stock photo, credited in supabase/seed/README.md.
    photoUrl: "/images/demo/worker-selam-a.jpg",
    isDemo: true,
  } satisfies WorkerSummary,
  feature: {
    title: "Verified Professionals",
    description: "All our workers are verified and trusted.",
    linkLabel: "Learn More",
  },
  stat: { value: "10K+", label: "Happy Customers" },
  alerts: [
    { tone: "success", title: "Payment Successful!", body: "You can now view the phone number." },
    { tone: "info", title: "Welcome to Digital Workers!", body: "Find the right professional easily." },
    { tone: "warning", title: "Please complete your profile", body: "to unlock more features." },
    { tone: "error", title: "Payment Failed", body: "Please try again later." },
  ],
  chips: ["Nanny", "Driver", "Chef", "Tutor"],
  category: { slug: "houseworkers", name: "Houseworkers" },
  location: "addis-ababa",
  emailPlaceholder: "Enter your email",
  verifiedOnly: "Verified Only",
  buttons: { getStarted: "Get Started", search: "Search", unlock: "Unlock Contact", learnMore: "Learn More" },
  iconButtons: { next: "Next", save: "Save worker", share: "Share", add: "Add" },
} as const;

const DEMO_CHECKOUT_WORKER: CheckoutWorker = {
  id: "demo-selam-a",
  displayName: "Selam A. (demo)",
  profession: "Houseworker",
  location: "Addis Ababa",
  yearsExperience: 4,
  photo: null,
  verified: true,
};

const demoPayment = (status: PurchaseDetail["status"], extra: Partial<PurchaseDetail> = {}): PurchaseDetail => ({
  paymentId: "demo-payment",
  createdAt: "2026-12-01T09:00:00Z",
  amountSantim: 5000,
  currency: "ETB",
  status,
  reference: "DW-DEMO-REFERENCE",
  hasContact: false,
  needsReview: false,
  location: DEMO_CHECKOUT_WORKER.location,
  worker: {
    id: DEMO_CHECKOUT_WORKER.id,
    displayName: DEMO_CHECKOUT_WORKER.displayName,
    profession: DEMO_CHECKOUT_WORKER.profession,
    isListed: true,
    photo: null,
    verified: true,
  },
  ...extra,
});

/**
 * Checkout states for /design-system only (development). The methods are
 * invented placeholders: no payment provider is integrated.
 */
export const DEMO_CHECKOUT: {
  methods: readonly PaymentMethod[];
  checkouts: readonly { label: string; checkout: Checkout }[];
  results: readonly { label: string; purchase: PurchaseDetail }[];
} = {
  methods: [
    { code: "demo_a", name: "Demo wallet", description: "Placeholder method, not a real provider" },
    { code: "demo_b", name: "Demo bank", description: "Placeholder method, not a real provider" },
  ],
  checkouts: [
    { label: "maintenance mode", checkout: { kind: "maintenance", worker: DEMO_CHECKOUT_WORKER, priceSantim: 5000 } },
    { label: "no provider (today)", checkout: { kind: "payments-unavailable", worker: DEMO_CHECKOUT_WORKER, priceSantim: 5000 } },
    { label: "methods enabled", checkout: { kind: "ready", worker: DEMO_CHECKOUT_WORKER, priceSantim: 5000 } },
    { label: "account disabled", checkout: { kind: "account-disabled", worker: DEMO_CHECKOUT_WORKER, priceSantim: 5000 } },
    { label: "already unlocked", checkout: { kind: "already-unlocked", worker: DEMO_CHECKOUT_WORKER } },
    {
      label: "payment in progress",
      checkout: { kind: "payment-in-progress", worker: DEMO_CHECKOUT_WORKER, paymentId: "demo-payment" },
    },
    { label: "not available", checkout: { kind: "not-available" } },
    { label: "error", checkout: { kind: "error" } },
  ],
  results: [
    { label: "pending", purchase: demoPayment("pending") },
    { label: "paid", purchase: demoPayment("succeeded", { hasContact: true }) },
    { label: "failed", purchase: demoPayment("failed") },
    { label: "cancelled", purchase: demoPayment("cancelled") },
    { label: "needs review", purchase: demoPayment("failed", { needsReview: true }) },
    { label: "refunded", purchase: demoPayment("refunded") },
  ],
};

/* Admin dashboard preview, /design-system/admin only (development, spec 0010). Every figure is invented. */

/** Demo figures for a period, with the sections a role may not see left out, as the database does. */
export function demoAdminDashboard(
  period: Period,
  permissions: readonly AdminPermission[],
  empty: boolean,
  now: Date,
): AdminDashboard {
  const has = (p: AdminPermission) => permissions.includes(p);
  const step = { day: 1, week: 7, month: 30, year: 365 }[period.view];
  const count = Math.ceil(daysInPeriod(period.from, period.to) / step);
  // A fixed wave that grows, so screenshots of the same period always match.
  const wave = (i: number, scale: number) =>
    empty ? 0 : Math.round(scale * step * (0.35 + (0.5 * i) / Math.max(1, count - 1) + 0.15 * Math.sin(i * 1.7)));
  const series = Array.from({ length: count }, (_, i) => ({
    date: addDays(period.from, i * step),
    ...(has("workers") && { workers: wave(i, 4) }),
    ...(has("customers") && { customers: wave(i, 30) }),
    ...((has("customers") || has("finance")) && { purchases: wave(i, 12) }),
    ...(has("finance") && { revenue: wave(i, 12) * 5000 }),
  }));
  const figure = (total: number, current: number, previous: number): Figure =>
    empty ? { total: 0, current: 0, previous: 0 } : { total, current, previous };
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  return {
    workers: has("workers")
      ? { ...figure(1248, 112, 100), verified: empty ? 0 : 1072, pending: empty ? 0 : 148, suspended: empty ? 0 : 21 }
      : null,
    customers: has("customers") ? figure(24_560, 1150, 1000) : null,
    purchases: has("customers") || has("finance") ? figure(24_900, 480, 500) : null,
    revenue: has("finance") ? figure(124_500_000, 2_400_000, 2_000_000) : null,
    recentWorkers: has("workers")
      ? empty
        ? []
        : [
            { id: "demo-1", displayName: "Selam A. (demo)", profession: "Houseworker", photoKey: "/images/demo/worker-selam-a.jpg", isListed: true, verificationStatus: "verified" },
            { id: "demo-2", displayName: "Abebe K. (demo)", profession: "Delivery Worker", photoKey: null, isListed: false, verificationStatus: "pending" },
            { id: "demo-3", displayName: "Fitsum G. (demo)", profession: "Chef", photoKey: null, isListed: false, verificationStatus: "suspended" },
          ]
      : null,
    sales: has("finance")
      ? empty
        ? []
        : [
            { category: "Houseworkers", amountSantim: 1_008_000 },
            { category: "Delivery Workers", amountSantim: 816_000 },
            { category: "Chefs", amountSantim: 336_000 },
            { category: "Drivers", amountSantim: 160_000 },
            { category: null, amountSantim: 80_000 },
          ]
      : null,
    transactions: has("finance")
      ? empty
        ? []
        : (["succeeded", "succeeded", "pending", "failed", "refunded"] as const).map((status, i) => ({
            id: `demo-${i}`,
            amountSantim: 5000,
            status,
            needsReview: status === "failed",
            createdAt: ago(i),
            workerName: i === 4 ? null : "Selam A. (demo)",
            customerName: "Demo Customer",
          }))
      : null,
    needsReview: has("finance") && !empty ? 1 : 0,
    series,
  };
}

/** One demo event per common kind, newest first. */
export function demoAdminActivity(now: Date): ActivityEvent[] {
  const worker = { id: "demo-3", name: "Fitsum G. (demo)", profession: "Chef", photoKey: null };
  const selam = { id: "demo-1", name: "Selam A. (demo)", profession: "Houseworker", photoKey: "/images/demo/worker-selam-a.jpg" };
  const customer = { id: "demo-customer", name: "Demo Customer" };
  const admin = { name: "Demo Admin", role: "super_admin" };
  const base = {
    result: "success" as const, action: null, code: null,
    actor: null, worker: null, profile: null, paymentId: null, amountSantim: null, category: null, changed: [],
    oldStatus: null, status: null, oldPriceSantim: null, priceSantim: null, oldRole: null, role: null,
    issue: null, revokedAccess: false, testMode: false, provider: null, providerState: null, rows: null, report: null, format: null, backfilled: false,
    subcategory: null, job: null, ticket: null, priceRules: null,
  };
  const events: (Partial<ActivityEvent> & Pick<ActivityEvent, "area" | "kind">)[] = [
    { area: "worker", kind: "worker_verified", worker, actor: admin, changed: ["status"], oldStatus: "pending", status: "verified" },
    { area: "purchase", kind: "contact_purchased", worker: selam, profile: customer, paymentId: "demo-0", amountSantim: 5000 },
    { area: "customer", kind: "customer_registered", profile: customer, actor: { name: "Demo Customer", role: "customer" } },
    { area: "finance", kind: "payment_confirmed", worker: selam, profile: customer, paymentId: "demo-0", amountSantim: 5000 },
    { area: "worker", kind: "worker_price_changed", worker: selam, actor: admin, changed: ["price"], oldPriceSantim: 5000, priceSantim: 6000 },
    { area: "worker", kind: "worker_suspended", worker, actor: admin, changed: ["status"], oldStatus: "verified", status: "suspended" },
    { area: "finance", kind: "refund_recorded", worker: selam, profile: customer, actor: admin, paymentId: "demo-4", amountSantim: 5000, revokedAccess: true },
    { area: "worker", kind: "worker_updated", worker: selam, actor: admin, changed: ["about", "skills", "languages", "location"] },
    { area: "role", kind: "role_changed", profile: { id: "demo-admin", name: "Demo Colleague" }, oldRole: "customer", role: "finance_admin" },
    { area: "settings", kind: "price_rules_changed", actor: admin, priceRules: { defaultSantim: 5000, minSantim: 2000, maxSantim: 50_000 } },
    { area: "category", kind: "category_created", category: "Gardeners", actor: admin },
    { area: "worker", kind: "worker_deleted", actor: admin },
    { area: "worker", kind: "worker_created", worker: selam, backfilled: true },
  ];
  const minutes = [2, 5, 12, 18, 95, 300, 1500, 3000, 4000, 5000, 9000, 20_000, 40_000];
  return events.map((e, i) => ({
    ...base,
    ...e,
    id: i + 1,
    occurredAt: new Date(now.getTime() - minutes[i] * 60_000).toISOString(),
  }));
}

/* ------------------------------------------------------------------------- */
/* Audit Logs previews, /design-system/admin/audit-log (spec 0017)          */
/* ------------------------------------------------------------------------- */

/* Notifications previews (spec 0018): one of each look, newest first. No contact details. */

export const DEMO_NOTIFICATION_PREFERENCES: NotificationPreferences = { system: true, payments: true, workers: true, customers: false, support: true };

export function demoNotifications(now: Date): AdminNotification[] {
  const none = {
    result: "success", actor_id: null, actor_name: null, actor_role: null,
    worker_id: null, worker_name: null, worker_profession: null, worker_photo_key: null,
    profile_id: null, profile_name: null, payment_id: null, payment_reference: null, amount_santim: null, archived_at: null, details: {},
  };
  const worker = { worker_id: "demo-1", worker_name: "Selam A. (demo)", worker_profession: "Houseworker", worker_photo_key: "/images/demo/worker-selam-a.jpg" };
  const payment = { ...worker, payment_id: "demo-0", payment_reference: "DEMO-001243", amount_santim: 5000 };
  const customer = { profile_id: "demo-customer", profile_name: "Demo Customer" };
  const admin = { actor_id: "user_demo", actor_name: "Demo Admin", actor_role: "super_admin" };
  const rows: [Partial<NotificationRow> & Pick<NotificationRow, "area" | "kind">, minutes: number][] = [
    [{ ...worker, ...admin, area: "worker", kind: "worker_created" }, 2],
    [{ ...payment, area: "finance", kind: "payment_confirmed" }, 5],
    [{ ...payment, area: "finance", kind: "payment_failed", payment_reference: "DEMO-001242" }, 12],
    [{ ...customer, area: "customer", kind: "customer_registered" }, 18],
    [{ ...customer, area: "support", kind: "ticket_created", details: { ticket: 142, category: "payment", priority: "high" } }, 40],
    [{ ...worker, ...admin, area: "worker", kind: "worker_verified" }, 60],
    [{ ...admin, area: "settings", kind: "maintenance_on" }, 130],
    [{ ...admin, area: "security", kind: "access_denied", result: "denied", details: { action: "open_page", code: "finance" } }, 190],
    [{ ...admin, area: "role", kind: "role_changed", profile_id: "user_other", profile_name: "Demo Colleague with quite a long name", details: { old_role: "customer", role: "finance_admin" } }, 1500],
    [{ area: "system", kind: "job_failed", details: { job: "payment_check" } }, 3000],
    [{ area: "worker", kind: "worker_suspended" }, 9000],
  ];
  return rows.flatMap(([r, minutes], i) => {
    const [category, priority] = NOTIFICATION_RULES[r.kind];
    const at = new Date(now.getTime() - minutes * 60_000).toISOString();
    const n = notificationFromRow({ ...none, ...r, notification_id: 24 - i, id: 1284 - i, category, priority, occurred_at: at, read_at: i < 3 ? null : at });
    return n ? [n] : [];
  });
}

/** The record beside one demo notification. Already read: marking it needs a real admin. */
export function demoNotificationDetail(n: AdminNotification): NotificationDetail {
  const { worker, paymentId, profile, role, occurredAt } = n.event;
  return {
    notification: { ...n, read: true },
    worker: worker && { status: n.event.kind === "worker_created" ? "pending" : "verified", location: "Addis Ababa", area: "Bole", createdAt: occurredAt, photoId: null },
    payment: paymentId ? { status: n.event.kind === "payment_failed" ? "failed" : "succeeded", test: true, amountSantim: 5000 } : null,
    person: profile && { role: role ?? "customer", createdAt: occurredAt },
    ticket: n.event.ticket === null ? null : { id: n.event.ticket, status: "open", priority: "high", category: "payment" },
  };
}

export const DEMO_NOTIFICATION_OVERVIEW: NotificationOverview = {
  unread: 3, total: 24, today: 7, newestId: 24,
  categories: { system: 4, payments: 7, workers: 6, customers: 4, support: 1, security: 2 },
  health: { passed: 4, run: 4, skipped: 0, failed: [] },
};

export const DEMO_AUDIT_OVERVIEW: AuditOverview = { total: 1284, activeAdmins: 6, succeeded: 942, notSucceeded: 17, securityAlerts: 4 };

/** Written as database rows, so the preview goes through the same mapping. Addresses are from ranges kept for examples. */
export function demoAuditEvents(now: Date): AuditEvent[] {
  const none = {
    result: "success", actor_id: "user_demo", actor_name: "Demo Admin", actor_role: "super_admin",
    worker_id: null, worker_name: null, worker_profession: null, worker_photo_key: null,
    profile_id: null, profile_name: null, payment_id: null, amount_santim: null, details: {},
    ip: "203.0.113.24", ip_verified: true, user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0",
  };
  const worker = { worker_id: "demo-1", worker_name: "Selam A. (demo)", worker_profession: "Houseworker" };
  const finance = { actor_name: "Demo Finance Colleague", actor_role: "finance_admin", ip: "2001:db8:85a3::8a2e:370:7334" };
  const system = { actor_id: null, actor_name: null, actor_role: null, ip: null, ip_verified: null, user_agent: null };
  const rows: (Partial<AuditRow> & Pick<AuditRow, "area" | "kind">)[] = [
    {
      ...worker, area: "worker", kind: "worker_price_changed",
      details: {
        changed: ["name", "experience", "price"], old_price_santim: 5000, price_santim: 6000,
        changes: { experience: { from: 4, to: 5 } },
      },
    },
    { ...worker, ...finance, area: "finance", kind: "action_failed", result: "failed", payment_id: "demo-4", amount_santim: 5000, details: { action: "admin_record_refund", code: "DW005" } },
    { ...finance, area: "security", kind: "access_denied", result: "denied", details: { action: "open_page", code: "workers" } },
    { ...worker, area: "worker", kind: "worker_verified", details: { changed: ["status"], old_status: "pending", status: "verified" } },
    { area: "role", kind: "role_changed", profile_id: "user_other", profile_name: "Demo Colleague", details: { old_role: "customer", role: "finance_admin" } },
    { area: "security", kind: "admin_session_started", profile_id: "user_demo", profile_name: "Demo Admin", ip_verified: false },
    { ...system, ...worker, area: "finance", kind: "payment_confirmed", payment_id: "demo-0", amount_santim: 5000 },
    { ...worker, ...finance, area: "finance", kind: "refund_recorded", payment_id: "demo-4", amount_santim: 5000, details: { revoked_access: true } },
    { area: "settings", kind: "maintenance_on", ip: null, user_agent: null },
    { area: "category", kind: "category_updated", details: { category: "Gardeners", changed: ["order"], changes: { order: { from: 4, to: 2 } } } },
    { area: "customer", kind: "customer_disabled", profile_id: "user_customer", profile_name: "Demo Customer" },
    { area: "security", kind: "audit_exported", details: { rows: 1284 } },
  ];
  return rows
    .map((r, i) => auditEventFromRow({ ...none, ...r, id: 1284 - i, occurred_at: new Date(now.getTime() - (i * i * 47 + 3) * 60_000).toISOString() }))
    .filter((e) => e !== null);
}

export function demoAuditDetail(now: Date, failed: boolean): AuditDetail {
  const events = demoAuditEvents(now);
  const event = events[failed ? 1 : 0];
  return { event, related: events.filter((e) => e !== event && e.worker).slice(0, 3) };
}

/* ------------------------------------------------------------------------- */
/* Worker Management previews, /design-system/admin/workers (spec 0011)      */
/* ------------------------------------------------------------------------- */

const demoId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** [name, profession, category slug, city, years, status, price in ETB, published] */
const DEMO_ADMIN_WORKERS = [
  ["Selam A. (demo)", "Houseworker", "houseworkers", "Addis Ababa", 5, "verified", 50, true],
  ["Abebe K. (demo)", "Delivery Worker", "delivery-workers", "Adama", 3, "pending", 50, true],
  ["Meron T. (demo)", "Nanny", "nannies", "Hawassa", 8, "verified", 75, true],
  ["Dawit M. (demo)", "Driver", "drivers", "Bahir Dar", 0, "suspended", 60, true],
  ["Hana G. (demo)", "Private Tutor for Mathematics and Physics", "tutors", "Dire Dawa", 12, "rejected", 1250, false],
  ["Fitsum G. (demo)", "Chef", "chefs", "Mekelle", 1, "pending", 100, false],
] as const;

export const DEMO_ADMIN_CATEGORIES: readonly AdminCategory[] = [
  ["houseworkers", "Houseworkers"],
  ["delivery-workers", "Delivery Workers"],
  ["nannies", "Nannies"],
  ["drivers", "Drivers"],
  ["tutors", "Tutors"],
  ["chefs", "Chefs"],
].map(([slug, name], i) => ({ id: demoId(900 + i), slug, name, sortOrder: i, isActive: slug !== "chefs" }));

export const DEMO_WORKER_COUNTS: WorkerCounts = {
  total: 1248,
  verified: 1072,
  pending: 148,
  rejected: 7,
  suspended: 21,
  drafts: 64,
};

export const DEMO_WORKER_LOCATIONS: readonly WorkerLocation[] = [
  { slug: "addis-ababa", name: "Addis Ababa" },
  { slug: "adama", name: "Adama" },
  { slug: "hawassa", name: "Hawassa" },
];

export const DEMO_ADMIN_WORKER_LIST: readonly AdminWorkerListItem[] = DEMO_ADMIN_WORKERS.map(
  ([displayName, profession, categorySlug, location, yearsExperience, verificationStatus, price, isListed], i) => ({
    id: demoId(i + 1),
    workerNumber: 123 + i,
    displayName,
    profession,
    specialization: i === 0 ? "Deep cleaning" : null,
    categorySlug,
    categoryName: DEMO_ADMIN_CATEGORIES.find((c) => c.slug === categorySlug)?.name ?? categorySlug,
    location,
    yearsExperience,
    verificationStatus,
    unlockPriceSantim: price * 100,
    photoKey: i === 0 ? "/images/demo/worker-selam-a.jpg" : null,
    mainPhotoId: null,
    isListed,
    firstPublishedAt: isListed || i === 2 ? "2026-12-02T09:00:00Z" : null,
    hasPhone: i !== 5,
    createdAt: "2026-12-01T09:00:00Z",
  }),
);

/** One worker's page. Private fields say "demo" and there is never a phone number. */
export function demoAdminWorker(status: AdminWorkerDetail["verificationStatus"] = "pending"): AdminWorkerDetail {
  return {
    ...DEMO_ADMIN_WORKER_LIST[0],
    subcategoryId: null,
    subcategoryName: null,
    fullName: "Demo Full Name",
    email: "demo@example.com",
    area: "Bole",
    neighborhood: "Demo neighborhood",
    bio: "Experienced and reliable houseworker with over 5 years of experience in home care and cleaning.",
    skills: ["Cleaning", "Cooking", "Child Care"],
    languages: ["Amharic", "English"],
    availability: "flexible",
    verificationStatus: status,
    suspendedFrom: status === "suspended" ? "verified" : null,
    photos: [1, 2, 3].map((n) => ({ id: demoId(800 + n), isMain: n === 1 })),
    consentRecordedAt: "2026-12-01T09:00:00Z",
    phoneE164: null,
    purchaseCount: status === "verified" ? 3 : 0,
    updatedAt: "2026-12-10T09:00:00Z",
  };
}

export const DEMO_WORKER_HISTORY: readonly WorkerHistoryEntry[] = [
  {
    id: 2,
    oldStatus: "rejected",
    newStatus: "verified",
    checks: ["id_seen", "phone_confirmed", "references_called"],
    note: null,
    actorName: "Demo Admin",
    createdAt: "2026-12-10T09:00:00Z",
  },
  {
    id: 1,
    oldStatus: "pending",
    newStatus: "rejected",
    checks: [],
    note: "The phone number did not answer. Call again next week.",
    actorName: null,
    createdAt: "2026-12-05T09:00:00Z",
  },
];

/* ------------------------------------------------------------------------- */
/* Transactions previews, /design-system/admin/payments (spec 0014)          */
/* ------------------------------------------------------------------------- */

/** Invented names: no real payment provider is connected. */
const DEMO_PROVIDERS = [
  { code: "demo-a", name: "Provider A (demo)" },
  { code: "demo-b", name: "Provider B (demo)" },
  { code: "demo-c", name: "Provider C (demo)" },
];
export const DEMO_PAYMENT_PROVIDERS: readonly PaymentProvider[] = DEMO_PROVIDERS;

type DemoPayment = Pick<AdminPaymentListItem, "status"> & Partial<AdminPaymentListItem>;

export function demoPayments(now: Date): AdminPaymentListItem[] {
  const rows: DemoPayment[] = [
    { status: "succeeded" },
    { status: "succeeded", mode: "test" },
    { status: "pending" },
    { status: "failed", issue: "amount_mismatch" },
    { status: "refunded", access: "revoked" },
    { status: "cancelled" },
    { status: "succeeded", access: "none", issue: "duplicate_payment", amountSantim: 125_000 },
    { status: "succeeded", customer: null, worker: null },
  ];
  const customers = ["Demo Customer One", "Demo Customer Two", "A Demo Customer With A Very Long Name"];
  const workers = [
    { id: "demo-1", name: "Selam A. (demo)", photoKey: "/images/demo/worker-selam-a.jpg" },
    { id: "demo-2", name: "Abebe K. (demo)", photoKey: null },
  ];
  return rows.map((row, i) => ({
    id: demoId(900 + i),
    createdAt: new Date(now.getTime() - i * 47 * 3_600_000).toISOString(),
    amountSantim: 5000,
    currency: "ETB",
    mode: "live",
    provider: DEMO_PROVIDERS[i % 3].code,
    providerName: DEMO_PROVIDERS[i % 3].name,
    reference: `DW-DEMO0000000000000${String(100 + i)}`,
    transactionId: row.status === "succeeded" || row.status === "refunded" ? `demo-tx-${100 + i}` : null,
    customer: { id: "demo-customer", name: customers[i % 3], email: "" },
    worker: workers[i % 2],
    access: row.status === "succeeded" ? "unlocked" : "none",
    issue: null,
    ...row,
  }));
}

export function demoPaymentAnalytics(period: Period, empty: boolean): PaymentAnalytics {
  const step = { day: 1, week: 7, month: 30, year: 365 }[period.view];
  const count = Math.ceil(daysInPeriod(period.from, period.to) / step);
  const series = Array.from({ length: count }, (_, i) => {
    // Every seventh point has no payments, to show the gap in the success rate.
    const quiet = empty || i % 7 === 5;
    const successful = quiet ? 0 : Math.round(step * (40 + (60 * i) / count + 14 * Math.sin(i * 1.7)));
    const failed = quiet ? 0 : (i * 3) % 5;
    const cancelled = quiet ? 0 : i % 2;
    return {
      date: addDays(period.from, i * step),
      revenue: successful * 5000,
      transactions: successful + failed + cancelled,
      successful,
      failed,
      cancelled,
    };
  });
  const sum = (key: "revenue" | "successful" | "failed" | "cancelled") => series.reduce((n, p) => n + p[key], 0);
  const [successful, failed, cancelled] = [sum("successful"), sum("failed"), sum("cancelled")];
  const pending = empty ? 0 : 4;
  const transactions = successful + failed + cancelled + pending;
  const part = (share: number) => Math.round(successful * share);
  return {
    revenue: { total: empty ? 0 : 124_500_000, current: sum("revenue"), previous: Math.round(sum("revenue") / 1.2) },
    counts: { transactions, previousTransactions: Math.round(transactions / 1.15), successful, failed, cancelled, pending, refunded: empty ? 0 : 3 },
    attention: { needs_review: empty ? 0 : 2, stuck: empty ? 0 : 1, no_access: 0 },
    providers: empty
      ? []
      : [
          { ...DEMO_PROVIDERS[0], enabled: true, mode: "live", successful: part(0.72), revenue: part(0.72) * 5000 },
          { ...DEMO_PROVIDERS[1], enabled: true, mode: "live", successful: part(0.22), revenue: part(0.22) * 5000 },
          { ...DEMO_PROVIDERS[2], enabled: false, mode: "live", successful: part(0.06), revenue: part(0.06) * 5000 },
        ],
    series,
  };
}

/** One transaction in the given state, with its history. */
export function demoPaymentDetail(
  state: "refundable" | "review" | "pending" | "refunded",
  now: Date,
): { payment: AdminPaymentDetail; history: PaymentHistory } {
  const list = demoPayments(now);
  const base = { refundable: list[0], review: list[3], pending: list[2], refunded: list[4] }[state];
  const at = (minutes: number) => new Date(Date.parse(base.createdAt) + minutes * 60_000).toISOString();
  const paid = state === "refundable" || state === "refunded";
  const system = { oldStatus: "pending", issue: null, actor: null };
  const admin = { name: "Demo Admin", role: "finance_admin" };
  return {
    payment: {
      ...base,
      providerEnabled: true,
      workerProfession: "Houseworker",
      updatedAt: at(3),
      succeededAt: paid ? at(3) : null,
      refundedAt: state === "refunded" ? at(600) : null,
      purchase: paid ? { id: demoId(990), createdAt: at(3), revokedAt: state === "refunded" ? at(600) : null } : null,
      refund:
        state === "refunded"
          ? { amountSantim: 5000, reason: "Demo reason", reference: "DEMO-1", revokedAccess: true, recordedByName: admin.name, createdAt: at(600) }
          : null,
      resolution: null,
      receivedSantim: state === "review" ? 4000 : null,
    },
    history: {
      changes: [
        ...(paid ? [{ ...system, id: 1, at: at(3), kind: "payment_confirmed", status: "succeeded" }] : []),
        ...(state === "review"
          ? [{ ...system, id: 2, at: at(3), kind: "payment_needs_review", status: "failed", issue: "amount_mismatch" }]
          : []),
        ...(state === "refunded"
          ? [{ id: 3, at: at(600), kind: "refund_recorded", oldStatus: null, status: null, issue: null, actor: admin }]
          : []),
      ],
      events:
        state === "pending"
          ? []
          : [
              {
                id: 1,
                eventId: "demo-event-1",
                source: "webhook",
                type: "payment.finished (demo)",
                outcome: state === "review" ? "needs_review" : "recorded",
                errorCode: null,
                deliveries: 2,
                receivedAt: at(3),
              },
            ],
    },
  };
}

/* Reports (spec 0015) -------------------------------------------------------- */

/** [views, purchases, favourites] of each demo worker. */
const DEMO_REPORT_COUNTS = [
  [820, 96, 41],
  [610, 71, 35],
  [540, 44, 52],
  [330, 30, 12],
  [210, 3, 18],
  [90, 0, 4],
] as const;

export function demoReportWorkers(): WorkerLine[] {
  const rows = DEMO_ADMIN_WORKERS.map(([name, profession, slug, city, , , price], i): WorkerLine => {
    const [views, purchases, favourites] = DEMO_REPORT_COUNTS[i];
    return {
      id: demoId(700 + i),
      name,
      profession,
      photoKey: i === 0 ? "/images/demo/worker-selam-a.jpg" : null,
      category: DEMO_ADMIN_CATEGORIES.find((c) => c.slug === slug)?.name ?? profession,
      location: city,
      views,
      countedPurchases: purchases,
      favourites,
      purchases,
      revenue: purchases * price * 100,
    };
  });
  const deleted = { id: null, name: null, profession: "", photoKey: null, category: "", location: "" };
  return [...rows, { ...deleted, views: 0, countedPurchases: 0, favourites: 0, purchases: 2, revenue: 10_000 }];
}

export function demoReportFilterOptions(): ReportFilterOptions {
  return {
    categories: DEMO_ADMIN_CATEGORIES.map((c) => ({ value: c.slug, label: c.name })),
    locations: ["Addis Ababa", "Adama", "Hawassa", "Bahir Dar"].map((label) => ({
      value: label.toLowerCase().replace(" ", "-"),
      label,
    })),
    providers: DEMO_PROVIDERS.map((p) => ({ value: p.code, label: p.name })),
  };
}

export function demoReportPayments(now: Date): PaymentLine[] {
  return demoPayments(now).map((p) => ({
    id: p.id,
    createdAt: p.createdAt,
    reference: p.reference,
    workerName: p.worker?.name ?? null,
    provider: p.providerName,
    amountSantim: p.amountSantim,
    status: p.status,
  }));
}

export function demoReportExports(now: Date): ReportExport[] {
  const period = { range: "30d", from: "2026-11-01", to: "2026-11-30", view: "day" } as const;
  const rows = [
    { report: "overview", format: "pdf" },
    { report: "payments", format: "xlsx", provider: "demo-a", status: "succeeded" },
    { report: "workers", format: "csv", category: "drivers", location: "addis-ababa" },
    { report: "customers", format: "pdf" },
  ] as const;
  return rows.map(({ format, ...filters }, i) => ({
    id: i + 1,
    at: new Date(now.getTime() - (i * 31 + 2) * 3_600_000).toISOString(),
    by: i === 3 ? null : "Demo Admin",
    format,
    period,
    filters: { ...NO_REPORT_FILTERS, sort: "revenue", page: 1, ...filters },
  }));
}

export function demoReport(report: ReportType, period: Period, empty: boolean): Report {
  const { series: base, counts, providers } = demoPaymentAnalytics(period, empty);
  const series = base.map((p, i) => ({
    ...p,
    purchases: p.successful,
    purchaseValue: p.revenue,
    customers: empty ? 0 : 6 + ((i * 5) % 9),
    workers: empty ? 0 : (i * 2) % 5,
  }));
  const sum = (key: "revenue" | "purchases" | "customers" | "workers") => series.reduce((n, p) => n + p[key], 0);
  const pair = (current: number, factor: number) => ({ current, previous: Math.round(current / factor) });
  const [revenue, purchases] = [sum("revenue"), sum("purchases")];
  const figures: Report["figures"] = {
    revenue: pair(revenue, 1.2),
    purchases: pair(purchases, 1.2),
    purchaseValue: pair(revenue, 1.16),
    customers: pair(sum("customers"), 1.15),
    workers: pair(sum("workers"), 1.08),
    conversion: { purchases, views: purchases * 9, previousPurchases: 0, previousViews: 0 },
    viewsSince: empty ? null : period.from,
  };
  const workers = empty ? [] : demoReportWorkers();
  const top = (by: "revenue" | "purchases" | "views" | "favourites") =>
    workers.filter((w) => w.id && w[by] > 0).sort((a, b) => b[by] - a[by]).slice(0, 5);
  const measured = (share: number) => {
    const n = empty ? 0 : Math.round(purchases * share);
    return { purchases: n, countedPurchases: n, views: n * 9, revenue: n * 5000 };
  };
  const categories = DEMO_ADMIN_CATEGORIES.map((c, i) => {
    const line = measured([0.3, 0.22, 0.18, 0.12, 0.1, 0.08][i] ?? 0);
    return { slug: c.slug, name: c.name, active: i !== 6, previousRevenue: Math.round(line.revenue / (0.8 + i * 0.1)), ...line };
  });
  const providerLines = providers.map((p, i) => ({
    code: p.code,
    name: p.name,
    payments: p.successful + 6 + i,
    successful: p.successful,
    failed: 4,
    cancelled: 2,
    pending: i,
    revenue: p.revenue,
  }));
  switch (report) {
    case "overview":
      return { report, figures, series, categories, providers: providerLines, topRevenue: top("revenue") };
    case "revenue":
      return { report, figures, series };
    case "workers":
      return {
        report,
        figures,
        categories,
        locations: demoReportFilterOptions().locations.map((l, i) => ({ slug: l.value, name: l.label, ...measured([0.5, 0.2, 0.2, 0.1][i]) })),
        topPurchased: top("purchases"),
        topViewed: top("views"),
        topFavourited: top("favourites"),
      };
    case "customers":
      return {
        report,
        figures,
        series,
        customers: empty
          ? { active: pair(0, 1), buyers: pair(0, 1), returning: pair(0, 1), retained: 0, purchases: 0, frequency: [0, 0, 0, 0, 0] }
          : { active: pair(312, 1.2), buyers: pair(140, 1.1), returning: pair(58, 1.3), retained: 44, purchases: 263, frequency: [82, 31, 14, 8, 5] },
      };
    case "categories":
      return { report, figures, categories };
    case "payments":
      return { report, figures, series, providers: providerLines, counts };
  }
}

/* ------------------------------------------------------------------------- */
/* Settings previews, /design-system/admin/settings-general (spec 0016)      */
/* ------------------------------------------------------------------------- */

const minutesAgo = (now: Date, m: number) => new Date(now.getTime() - m * 60_000).toISOString();

export function demoAdminSettings(now: Date): AdminSettings {
  return {
    ...DEFAULT_PUBLIC_SETTINGS,
    supportEmail: "support@example.com",
    requireAdmin2fa: false,
    version: 3,
    updatedAt: minutesAgo(now, 190),
    updatedBy: "Demo Admin",
  };
}

export function demoAdmins(): { people: AdminPerson[]; twoFactor: Record<string, boolean> } {
  const person = (n: number, p: Partial<AdminPerson>): AdminPerson => ({
    id: `user_demo${n}`,
    name: "",
    email: `demo${n}@example.com`,
    role: "admin",
    isActive: true,
    turnedOffAt: null,
    createdAt: "2026-11-12T09:00:00Z",
    isMe: false,
    ...p,
  });
  return {
    people: [
      person(1, { name: "Demo Admin", role: "super_admin", isMe: true }),
      person(2, { name: "Demo Colleague With A Long Name", email: "a.very.long.address.for.a.demo@example.com" }),
      person(3, { name: "Demo Accountant", role: "finance_admin" }),
      person(4, { isActive: false, turnedOffAt: "2026-12-20T09:00:00Z" }),
    ],
    twoFactor: { user_demo1: true, user_demo2: false, user_demo4: false },
  };
}

export function demoSignIns(now: Date): Record<string, SignInState> {
  const at = (m: number) => now.getTime() - m * 60_000;
  return {
    user_demo1: { twoFactor: true, sessions: [{ id: "s1", lastActiveAt: at(0), device: "Chrome, Windows", place: "Addis Ababa, Ethiopia" }] },
    user_demo2: {
      twoFactor: false,
      sessions: [
        { id: "s2", lastActiveAt: at(45), device: "Safari, iPhone", place: "Adama, Ethiopia" },
        { id: "s3", lastActiveAt: at(3000), device: "", place: "" },
      ],
    },
    user_demo3: { twoFactor: null, sessions: null },
    user_demo4: { twoFactor: false, sessions: [] },
  };
}

export const DEMO_SETTINGS_CATEGORIES: readonly SettingsCategory[] = DEMO_ADMIN_CATEGORIES.map((c, i) => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  isActive: c.isActive,
  iconKey: null,
  workers: [412, 188, 1, 96, 54, 0][i],
  subcategories:
    i === 0
      ? ["Deep cleaning", "Laundry", "Live-in"].map((name, n) => ({ id: demoId(950 + n), name, isActive: n < 2, workers: [120, 1, 0][n] }))
      : [],
}));

/** For the worker form previews: the same categories, with their subcategories. */
export const DEMO_FORM_CATEGORIES: readonly AdminCategory[] = DEMO_ADMIN_CATEGORIES.map((c, i) => ({
  ...c,
  subcategories: DEMO_SETTINGS_CATEGORIES[i].subcategories,
}));

export const DEMO_PRICE_RULES = { defaultSantim: 5000, minSantim: 2000, maxSantim: 50_000, version: 2, outsideCount: 3 };

export function demoPriceChanges(now: Date): PriceChange[] {
  const change = (id: number, c: Partial<PriceChange>): PriceChange => ({
    id,
    occurredAt: minutesAgo(now, id * 700),
    actor: "Demo Admin",
    worker: null,
    isRules: false,
    parts: [{ field: "price", from: 5000, to: 6000 }],
    ...c,
  });
  return [
    change(1, { worker: { id: demoId(1), name: "Selam A. (demo)" } }),
    change(2, {
      isRules: true,
      parts: [
        { field: "default", from: null, to: 5000 },
        { field: "max", from: 100_000_000, to: 50_000 },
      ],
    }),
    change(3, { worker: { id: demoId(5), name: "Hana G. (demo)" }, parts: [{ field: "price", from: 100_000, to: 125_000 }] }),
    change(4, { actor: null }),
  ];
}

/** Invented names: no real payment provider is connected. */
export function demoProviderStatus(now: Date): { providers: ProviderStatus[]; check: ServerCheck } {
  const providers = DEMO_PROVIDERS.map(({ code, name }, i) => ({
    code,
    name,
    description: ["Mobile money", "Bank payment", "Payment gateway"][i],
    mode: i === 2 ? ("test" as const) : ("live" as const),
    isEnabled: i === 0,
    readyAt: i === 2 ? null : "2026-12-10T09:00:00Z",
    lastEventAt: i === 0 ? minutesAgo(now, 12) : null,
    errors7d: i === 0 ? 2 : 0,
    openPayments: i === 0 ? 4 : 0,
  }));
  return {
    providers,
    check: {
      providers: providers.map((p, i) => ({
        code: p.code,
        integrated: i < 2,
        webhookUrl: `https://example.supabase.co/functions/v1/payment-webhook/${p.code}`,
        secrets: i < 2 ? [{ name: "DEMO_API_KEY", set: true }, { name: "DEMO_WEBHOOK_KEY", set: i === 0 }] : [],
      })),
      storage: { ok: true, publicBucket: true, privateBucket: true, mediaUrl: true, purge: false },
    },
  };
}

export function demoSystemStatus(now: Date, failed: number): SystemStatus {
  return {
    checkedAt: now.toISOString(),
    database: { sizeBytes: 53_477_376, version: "17.6" },
    jobs: { pending: 2, running: 0, failed, oldestDueAt: minutesAgo(now, 1) },
    schedules: [
      { name: "outbox-worker", active: true, lastRunAt: minutesAgo(now, 1), lastStatus: "succeeded" },
      { name: "daily-clean-up", active: true, lastRunAt: minutesAgo(now, 600), lastStatus: "succeeded" },
    ],
  };
}

/* Support tickets (spec 0019) ----------------------------------------------- */

const DEMO_TICKETS: [customer: string, subject: string, category: TicketCategory, priority: TicketPriority, status: TicketStatus, minutes: number, unread?: boolean][] = [
  ["Meron K. (demo)", "Payment failed but amount deducted", "payment", "high", "open", 45, true],
  ["Dawit L. (demo)", "The number does not answer", "contact_unlock", "medium", "in_progress", 180, true],
  ["Hanna G. (demo)", "Refund for a contact I unlocked twice", "refund", "high", "pending_customer", 1500],
  ["Bereket T. (demo)", "Worker did not arrive on the agreed day", "worker_complaint", "high", "open", 1700],
  ["Sara M. (demo)", "I cannot change my email address", "account", "low", "in_progress", 3000],
  ["Yonas A. (demo)", "The search page stays empty on my phone", "technical", "medium", "resolved", 4500],
  ["Liya F. (demo)", "Which documents do you check?", "general", "low", "closed", 9000],
];

export function demoTickets(now: Date): TicketListItem[] {
  return DEMO_TICKETS.map(([customerName, subject, category, priority, status, minutes, unread = false], i) => ({
    id: 142 - i, subject, category, priority, status, customerName, unread,
    createdAt: minutesAgo(now, minutes), customerImage: null, assigneeName: null,
  }));
}

export const DEMO_SUPPORT_OVERVIEW: SupportOverview = {
  total: 142, open: 24, inProgress: 18, pending: 12, finished: 88, high: 8, complaints: 15,
  createdChange: 12, finishedChange: -4,
  admins: [{ id: "user_demoA", name: "Demo Admin" }, { id: "user_demoB", name: "Second Admin (demo)" }],
};

export const DEMO_TICKET_HANDLERS: TicketHandler[] = [
  { id: "user_demoA", name: "Demo Admin", role: "super_admin" },
  { id: "user_demoB", name: "Second Admin (demo)", role: "admin" },
];

const demoTicketFile = (n: number, name: string, type: string): TicketFile => ({ id: `00000000-0000-4000-8000-00000000000${n}`, name, type, size: 245_000 * n });

function demoTicketMessages(at: (minutesAfter: number) => string): TicketMessage[] {
  return [
    {
      id: 1, side: "customer", author: null, createdAt: at(0),
      body: "Hello, I tried to unlock a contact but the payment page showed an error.\n\nThe money left my account. Please help.",
      files: [demoTicketFile(1, "payment-receipt.webp", "image/webp"), demoTicketFile(2, "bank-statement-december.pdf", "application/pdf")],
    },
    { id: 2, side: "support", author: "Demo Admin", createdAt: at(9), body: "Thank you for the receipt. We are checking this payment with the provider.", files: [] },
    { id: 3, side: "customer", author: null, createdAt: at(20), body: "Thank you. I will wait for your answer.", files: [] },
  ];
}

/** As in the database: what the role may not see is null. */
export function demoTicket(k: TicketListItem, permissions: readonly AdminPermission[]): AdminTicket {
  const [customers, finance] = [permissions.includes("customers"), permissions.includes("finance")];
  const money = k.category === "payment" || k.category === "refund";
  const at = (m: number) => new Date(Date.parse(k.createdAt) + m * 60_000).toISOString();
  const finished = k.status === "resolved" || k.status === "closed";
  return {
    id: k.id, subject: k.subject, category: k.category, priority: k.priority, status: k.status, createdAt: k.createdAt,
    reopenedCount: k.status === "in_progress" ? 1 : 0,
    canReopen: k.status === "resolved" || (k.status === "closed" && permissions.includes("roles")),
    openedBy: k.category === "account" ? "Demo Admin" : null,
    customer: { id: customers ? "user_demo" : null, name: k.customerName, email: "customer@example.com", phone: null, image: null },
    assignee: k.status === "open" ? null : { id: "user_demoA", name: "Demo Admin" },
    worker: k.category === "worker_complaint" ? { id: "demo-1", name: "Selam A. (demo)" } : null,
    paymentLinked: money,
    payment:
      money && finance
        ? {
            id: "demo", amountSantim: 5000, status: "failed", test: true, reference: "DEMO-REFERENCE", createdAt: k.createdAt,
            workerName: "Selam A. (demo)", issue: null, refundedAt: null, hasContact: false,
          }
        : null,
    customerRead: 3, messageCount: 3,
    messages: demoTicketMessages(at),
    notes: finished || k.status === "open" ? [{ id: 1, body: "The provider shows no charge for this reference. Waiting for the statement.", createdAt: at(12), author: "Demo Admin" }] : [],
  };
}

export function demoTicketPayments(now: Date): TicketPayment[] {
  return [{ id: "00000000-0000-4000-8000-000000000009", createdAt: minutesAgo(now, 60), amountSantim: 5000, status: "succeeded", workerName: "Selam A. (demo)" }];
}

export function demoMyTickets(now: Date): MyTicket[] {
  return demoTickets(now).slice(0, 6).map(({ id, subject, category, status, createdAt, unread }) => ({ id, subject, category, status, createdAt, unread }));
}

export function demoMyTicket(k: MyTicket): MyTicketDetail {
  const at = (m: number) => new Date(Date.parse(k.createdAt) + m * 60_000).toISOString();
  return {
    ...k, canReply: k.status !== "closed", replyUntil: k.status === "resolved" ? at(14 * 1440) : null, bySupport: false,
    paymentId: k.category === "payment" ? "00000000-0000-4000-8000-000000000009" : null, workerName: "Selam A. (demo)",
    messageCount: 3, messages: demoTicketMessages(at).map((m) => ({ ...m, author: null })),
  };
}
