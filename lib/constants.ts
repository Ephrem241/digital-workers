/**
 * All user-facing UI text lives here so Amharic can be added later by
 * swapping this module for a dictionary, without touching components.
 */

export const SITE = {
  name: "Digital Workers",
  tagline: "Find Trusted Professionals Near You.",
  slogan: "Skilled People. Better Opportunities.",
  description:
    "Discover skilled and reliable workers for your home, business, and everyday needs.",
} as const;

export const UI_TEXT = {
  logoHomeLabel: "Digital Workers home",
  pagination: {
    label: "Pagination",
    previous: "Previous page",
    next: "Next page",
    page: (n: number) => `Page ${n}`,
  },
  verification: {
    verified: "Verified",
    pending: "Pending verification",
    rejected: "Not verified",
    suspended: "Suspended",
  },
  price: {
    unlockFor: "Contact unlock price",
  },
} as const;
