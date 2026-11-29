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
  demo: {
    badge: "Demo",
    sectionNote: "Demo content for development. Not shown in production.",
  },
} as const;

/** Site routes. Pages that are not built yet show an honest "coming next" page. */
export const ROUTES = {
  home: "/",
  browse: "/browse",
  login: "/login",
  signup: "/signup",
  howItWorks: "/#how-it-works",
  getTheApp: "/#get-the-app",
  worker: (id: string) => `/workers/${encodeURIComponent(id)}`,
  /** The contact panel on a worker profile. */
  workerContact: (id: string) => `/workers/${encodeURIComponent(id)}#contact`,
  browseCategory: (slug: string) => `/browse?category=${encodeURIComponent(slug)}`,
} as const;

/**
 * Hero photograph. Set this once a licensed stock photo (or the company's own
 * photo, with the subject's consent) is placed in /public/images, and record
 * where it came from in `credit`. Never use a listed worker's photo here.
 * While null, the hero shows a brand panel instead.
 */
export const HERO_PHOTO: { src: string; alt: string; credit: string } | null = null;

/**
 * Locations offered in the hero search. Initial list; move to the database
 * when admins need to manage it.
 */
export const LOCATIONS = [
  { value: "addis-ababa", label: "Addis Ababa" },
  { value: "adama", label: "Adama" },
  { value: "bahir-dar", label: "Bahir Dar" },
  { value: "dire-dawa", label: "Dire Dawa" },
  { value: "gondar", label: "Gondar" },
  { value: "hawassa", label: "Hawassa" },
  { value: "mekelle", label: "Mekelle" },
] as const;

export const NAV_TEXT = {
  primaryLabel: "Main",
  skipToContent: "Skip to content",
  links: [
    { label: "Home", href: ROUTES.home },
    { label: "Browse Workers", href: ROUTES.browse },
    { label: "How It Works", href: ROUTES.howItWorks },
    { label: "Get the App", href: ROUTES.getTheApp },
  ],
  login: "Log in",
  signup: "Sign up",
  openMenu: "Open menu",
  closeMenu: "Close menu",
} as const;

export const HOME_TEXT = {
  hero: {
    titleStart: "Find Trusted Professionals",
    titleHighlight: "Near You.",
    subtitle: SITE.description,
    panelTagline: "Your trusted worker marketplace",
    // Each statement is true of how the platform works; no invented numbers.
    trust: [
      "Profiles managed by our team",
      "Pay per contact, no subscription",
      "Unlocked contacts stay yours",
    ],
  },
  search: {
    formLabel: "Search for workers",
    professionLabel: "Profession or name",
    professionPlaceholder: "Search for a profession...",
    locationLabel: "Location",
    locationPlaceholder: "All locations",
    submit: "Search",
  },
  categories: {
    title: "Popular Categories",
    description: "Find the right professional for your needs.",
  },
  featured: {
    title: "Featured Professionals",
    description: "Qualified, experienced and ready to help you.",
    viewAll: "View All Workers",
    professionLabel: "Profession",
    locationLabel: "Location",
    experience: (years: number) => `${years} ${years === 1 ? "year" : "years"} exp.`,
    unlock: "Unlock Contact",
    unlockFor: (name: string) => `Unlock contact for ${name}`,
    photoAlt: (name: string, profession: string) => `${name}, ${profession}`,
  },
  howItWorks: {
    title: "How It Works",
    description: "Three steps from search to conversation.",
    steps: [
      {
        title: "Discover Professionals",
        text: "Browse worker profiles by category and location, free of charge.",
      },
      {
        title: "Unlock Contact",
        text: "Pay once to see the phone number of the worker you choose.",
      },
      {
        title: "Connect Directly",
        text: "Call the worker yourself and agree on the details together.",
      },
    ],
  },
  app: {
    title: "Get the Digital Workers App",
    description: "Find and contact trusted professionals anywhere, anytime.",
    benefits: ["Easy search", "Your unlocked contacts in one place", "Built for your phone"],
    comingSoon: "Coming soon",
    googlePlay: "Google Play",
    appStore: "App Store",
  },
  testimonials: {
    title: "What Our Users Say",
  },
  footer: {
    description:
      "Connecting households and businesses in Ethiopia with skilled, reliable workers.",
    linksTitle: "Quick links",
    accountTitle: "Account",
    rights: "All rights reserved.",
  },
} as const;

export const BROWSE_TEXT = {
  title: "Browse Workers",
  description: "Search by profession and location, and compare profiles for free.",
  breadcrumbLabel: "Breadcrumb",
  filters: {
    title: "Filters",
    formLabel: "Filter workers",
    searchLabel: "Profession or name",
    searchPlaceholder: "e.g. nanny, driver",
    categoryLabel: "Category",
    categoryPlaceholder: "All categories",
    locationLabel: "Location",
    locationPlaceholder: "All locations",
    verifiedLabel: "Verified workers only",
    sortLabel: "Sort by",
    apply: "Apply filters",
    clear: "Clear all",
  },
  sorts: [
    { value: "recommended", label: "Recommended" },
    { value: "experience", label: "Most experience" },
    { value: "price-low", label: "Price: low to high" },
    { value: "price-high", label: "Price: high to low" },
  ],
  results: {
    count: (n: number) => `${n} ${n === 1 ? "worker" : "workers"} found`,
    pageOf: (page: number, total: number) => `Page ${page} of ${total}`,
    loading: "Loading workers…",
    activeFiltersLabel: "Active filters",
    removeFilter: (label: string) => `Remove filter: ${label}`,
    searchChip: (q: string) => `“${q}”`,
    verifiedChip: "Verified only",
  },
  empty: {
    noMatchTitle: "No workers match your filters",
    noMatchText: "Try a different profession or location, or clear the filters.",
    noWorkersTitle: "No worker profiles yet",
    noWorkersText:
      "Our team is adding verified professionals. Please check back soon.",
  },
} as const;

export const COMING_SOON_TEXT = {
  eyebrow: "Coming next",
  backHome: "Back to home",
  pages: {
    login: {
      title: "Log in",
      text: "Customer accounts are not available yet.",
    },
    signup: {
      title: "Sign up",
      text: "Customer accounts are not available yet.",
    },
  },
} as const;

export const PROFILE_TEXT = {
  metaTitle: (name: string, profession: string, location: string) =>
    `${name}, ${profession} in ${location}`,
  metaDescription: (name: string, profession: string, location: string) =>
    `View ${name}'s profile, a ${profession.toLowerCase()} in ${location}, on ${SITE.name}.`,
  photoAlt: (name: string, profession: string, location: string) =>
    `${name}, ${profession.toLowerCase()} in ${location}`,
  loading: "Loading worker profile…",
  facts: {
    label: "Worker details",
    location: "Location",
    experience: "Experience",
    experienceValue: (years: number) => `${years} ${years === 1 ? "year" : "years"}`,
    availability: "Availability",
    languages: "Languages",
  },
  availability: {
    "full-time": "Full-time",
    "part-time": "Part-time",
    "live-in": "Live-in",
    flexible: "Flexible hours",
  },
  verificationNote: {
    verified: "Our team has checked this worker's information.",
    pending: "Our team has not finished checking this worker's information yet.",
    rejected: "This worker's information could not be verified.",
    suspended: "This profile is currently suspended.",
  },
  about: (name: string) => `About ${name}`,
  skills: "Skills",
  contact: {
    title: "Contact details",
    priceLabel: "Contact unlock price",
    phoneLabel: "Phone number",
    phoneHidden: "Hidden until unlocked",
    unlock: "Unlock Contact",
    unavailableTitle: "Payments are not available yet",
    unavailableText:
      "You can browse profiles for free. Unlocking a contact will open once payments are available.",
    pointsLabel: "How unlocking works",
    points: [
      "Pay once to see this worker's phone number.",
      "The number is shown only after we confirm your payment.",
      "Unlocked contacts stay in your account.",
    ],
  },
  similar: {
    title: "Similar professionals",
    viewAll: "Browse all",
  },
  notFound: {
    title: "Worker not found",
    text: "This profile doesn't exist or is no longer listed.",
    browse: "Browse workers",
  },
} as const;
