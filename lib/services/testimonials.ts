import { DEMO_TESTIMONIALS, isDemoContentEnabled } from "@/lib/demo-data";
import type { Testimonial } from "@/types";

/**
 * There are no real testimonials yet. Development shows marked demo quotes;
 * production returns none, which hides the section. Only publish real quotes
 * with the customer's permission.
 */
export async function getTestimonials(): Promise<readonly Testimonial[]> {
  return isDemoContentEnabled() ? DEMO_TESTIMONIALS : [];
}
