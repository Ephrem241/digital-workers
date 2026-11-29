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

export const DEMO_WORKERS: readonly WorkerSummary[] = [
  {
    id: "demo-mekdes-t",
    displayName: "Mekdes T.",
    profession: "Nanny",
    location: "Addis Ababa",
    yearsExperience: 4,
    verificationStatus: "verified",
    unlockPriceSantim: 5000,
    photoUrl: null,
    isDemo: true,
  },
  {
    id: "demo-abebe-k",
    displayName: "Abebe K.",
    profession: "Delivery Worker",
    location: "Addis Ababa",
    yearsExperience: 5,
    verificationStatus: "verified",
    unlockPriceSantim: 5000,
    photoUrl: null,
    isDemo: true,
  },
  {
    id: "demo-selam-a",
    displayName: "Selam A.",
    profession: "Houseworker",
    location: "Adama",
    yearsExperience: 6,
    verificationStatus: "verified",
    unlockPriceSantim: 5000,
    photoUrl: null,
    isDemo: true,
  },
  {
    id: "demo-daniel-m",
    displayName: "Daniel M.",
    profession: "Driver",
    location: "Hawassa",
    yearsExperience: 7,
    verificationStatus: "pending",
    unlockPriceSantim: 7500,
    photoUrl: null,
    isDemo: true,
  },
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
