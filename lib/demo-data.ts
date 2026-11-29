/**
 * DEMO DATA for UI development only.
 *
 * - Every record is marked `isDemo: true`.
 * - No phone numbers, ever.
 * - Never rendered in production: services return it only when
 *   isDemoContentEnabled() is true.
 *
 * Replace with Supabase queries in lib/services once the admin dashboard can
 * create real workers.
 */
import type { Testimonial, WorkerSummary } from "@/types";

/** Demo content is allowed in development and tests, never in production. */
export function isDemoContentEnabled(nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
  return nodeEnv !== "production";
}

type DemoWorkerInput = Omit<WorkerSummary, "isDemo" | "photoUrl">;

function demo(w: DemoWorkerInput): WorkerSummary {
  return { ...w, photoUrl: null, isDemo: true };
}

export const DEMO_WORKERS: readonly WorkerSummary[] = [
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

export const DEMO_TESTIMONIALS: readonly Testimonial[] = [
  {
    id: "demo-t1",
    quote: "Digital Workers helped me find a reliable nanny for my child. The process was easy.",
    author: "Fitsum A.",
    isDemo: true,
  },
  {
    id: "demo-t2",
    quote: "I found a driver quickly and could see his experience before paying for the contact.",
    author: "Hana K.",
    isDemo: true,
  },
  {
    id: "demo-t3",
    quote: "Simple and clear. I only paid for the one contact I needed.",
    author: "Yonas D.",
    isDemo: true,
  },
];
