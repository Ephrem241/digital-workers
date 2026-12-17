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

/** Brand panel and banner copy (design system board, spec 0001). */
export const BRAND_TEXT = {
  promise: "Skilled. Verified. Reliable.",
  partner: "Your trusted partner for professional services in Ethiopia.",
  downloadApp: "Download Our App",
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
  loading: "Loading…",
  dismiss: "Dismiss",
  more: "More",
  search: {
    label: "Search for a profession",
    placeholder: "Search for a profession…",
    submit: "Search",
  },
  stores: {
    comingSoon: "Coming soon",
    googlePlay: { name: "Google Play" },
    appStore: { name: "App Store" },
    label: (store: string) => `${store}, coming soon`,
  },
  placeholder: {
    skyline: "Skyline illustration (asset needed)",
  },
} as const;

/** Site routes. Pages that are not built yet show an honest "coming next" page. */
export const ROUTES = {
  home: "/",
  browse: "/browse",
  login: "/login",
  signup: "/signup",
  account: "/account",
  /** Email, password and sign in methods, managed by Clerk. */
  accountSecurity: "/account/security",
  accountPurchases: "/account/purchases",
  accountPurchase: (id: string) => `/account/purchases/${encodeURIComponent(id)}`,
  accountContacts: "/account/contacts",
  accountFavorites: "/account/favorites",
  /** Pay to unlock one worker's contact. */
  checkout: (workerId: string) => `/account/checkout/${encodeURIComponent(workerId)}`,
  /** What happened to one payment. */
  checkoutResult: (paymentId: string) => `/account/checkout/result/${encodeURIComponent(paymentId)}`,
  accountProfile: "/account/profile",
  /** A page of an account list, for example the purchase history. */
  accountPage: (path: string, page: number) => (page > 1 ? `${path}?page=${page}` : path),
  /** Log in, then come back to `next` (a same-site path). */
  loginThen: (next: string) => `/login?next=${encodeURIComponent(next)}`,
  signupThen: (next: string) => `/signup?next=${encodeURIComponent(next)}`,
  howItWorks: "/#how-it-works",
  getTheApp: "/#get-the-app",
  about: "/about",
  faqs: "/faqs",
  contact: "/contact",
  privacy: "/privacy",
  terms: "/terms",
  worker: (id: string) => `/workers/${encodeURIComponent(id)}`,
  /** The contact panel on a worker profile. */
  workerContact: (id: string) => `/workers/${encodeURIComponent(id)}#contact`,
  browseCategory: (slug: string) => `/browse?category=${encodeURIComponent(slug)}`,

  /* Admin */
  admin: "/admin",
  adminWorkers: "/admin/workers",
  adminNewWorker: "/admin/workers/new",
  adminWorker: (id: string) => `/admin/workers/${encodeURIComponent(id)}`,
  adminCategories: "/admin/categories",
  adminCustomers: "/admin/customers",
  adminCustomer: (id: string) => `/admin/customers/${encodeURIComponent(id)}`,
  adminPayments: "/admin/payments",
  adminPayment: (id: string) => `/admin/payments/${encodeURIComponent(id)}`,
} as const;

/**
 * Cache tags for public data. Public reads that are cached across requests
 * tag themselves with these; every admin write expires the matching tag, so
 * cached data never outlives an admin edit. Never use them for phone numbers,
 * purchases or anything per customer (those are never cached).
 */
export const CACHE_TAGS = {
  workers: "public-workers",
  categories: "public-categories",
} as const;

/**
 * Hero photograph. Set this once a licensed stock photo (or the company's own
 * photo, with the subject's consent) is placed in /public/images, and record
 * where it came from in `credit`. Never use a listed worker's photo here.
 * While null, the hero shows a brand panel instead.
 */
export const HERO_PHOTO: { src: string; alt: string; credit: string } | null = {
  // Stock model, not a listed worker. Unsplash License (free for commercial
  // use). Source: https://unsplash.com/photos/3Qi0PkM_Wes
  src: "/images/hero-caregiver-with-child.jpg",
  alt: "A smiling woman holding a baby on her lap at home",
  credit: "Photo by Andrae Ricketts on Unsplash",
};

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
    { label: "About", href: ROUTES.about },
    { label: "FAQs", href: ROUTES.faqs },
    { label: "Contact", href: ROUTES.contact },
  ],
  /** The "Browse Workers" dropdown in the desktop header. */
  browseMenu: {
    toggle: (label: string) => `${label}: show categories`,
    all: "All workers",
  },
  login: "Log in",
  signup: "Sign up",
  account: "My account",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  /** Bottom tab bar on phones. */
  tabsLabel: "Quick navigation",
  tabs: {
    home: "Home",
    search: "Search",
    contacts: "Contacts",
    profile: "Profile",
  },
} as const;

export const HOME_TEXT = {
  hero: {
    badge: "Verified Professionals in Ethiopia",
    titleStart: "Find Trusted Professionals",
    titleHighlight: "Near You.",
    subtitle: SITE.description,
    panelTagline: "Your Trusted Worker Marketplace",
    trustLabel: "Why customers trust us",
    // Each statement is true of how the platform works; no invented numbers.
    // The count comes from the database (see lib/home.ts).
    verifiedCount: (n: number) => `${n} Verified ${n === 1 ? "Professional" : "Professionals"}`,
    trust: ["Profiles Checked by Our Team", "Pay Per Contact", "Contacts Stay Yours"],
    // Shorter wording of the same statements, for the one-row strip on phones.
    verifiedCountShort: (n: number) => `${n} Verified ${n === 1 ? "Worker" : "Workers"}`,
    trustShort: ["Checked Profiles", "Pay Per Contact", "Contacts Stay Yours"],
  },
  search: {
    formLabel: "Search for workers",
    professionLabel: "Profession or name",
    professionPlaceholder: "Search for a profession or name…",
    locationLabel: "Location",
    locationPlaceholder: "All areas",
    submit: "Search",
  },
  categories: {
    title: "Popular Categories",
    description: "Find the right professional for your needs.",
    viewAll: "View all",
    more: "More",
    moreLabel: "See all categories",
    /** Shorter tile labels for long category names (display only). */
    shortNames: { "other-professionals": "Others" } as Record<string, string>,
  },
  featured: {
    title: "Featured Professionals",
    description: "Qualified, experienced and ready to help you.",
    viewAll: "View All Workers",
    viewAllShort: "View all",
    professionLabel: "Profession",
    locationLabel: "Location",
    experience: (years: number) => `${years} ${years === 1 ? "year" : "years"} exp.`,
    unlock: "Unlock Contact",
    unlockFor: (name: string) => `Unlock contact for ${name}`,
    photoAlt: (name: string, profession: string) => `${name}, ${profession}`,
  },
  whyChoose: {
    title: "Why Choose Digital Workers?",
    // Each claim is true of how the platform works today.
    items: [
      { title: "Profiles Checked by Our Team", text: "Our team checks each worker's information before marking it verified." },
      { title: "Browse for Free", text: "Search by profession and location without an account." },
      { title: "Pay Per Contact", text: "Pay only for the contacts you choose. No subscription." },
      { title: "Contacts Stay Yours", text: "Every contact you unlock stays in your account." },
    ],
  },
  howItWorks: {
    title: "How It Works",
    steps: [
      {
        title: "Discover Professionals",
        text: "Browse verified professionals by category and location.",
      },
      {
        title: "Unlock Contact",
        text: "Pay once to get the worker's phone number.",
      },
      {
        title: "Connect Directly",
        text: "Call the worker and agree on the details together.",
      },
    ],
  },
  app: {
    title: "Get the Digital Workers App",
    description: "Find and contact trusted professionals anywhere, anytime.",
    benefitsLabel: "App features",
    benefits: ["Easy Search", "Pay Per Contact", "Access Your Contacts"],
    storesLabel: "App stores",
  },
  testimonials: {
    title: "What Our Customers Say",
    rating: (n: number) => `Rated ${n} out of 5`,
  },
  footer: {
    slogan: "Work Smart. Live Better.",
    linksTitle: "Quick Links",
    links: [
      { label: "Home", href: ROUTES.home },
      { label: "Browse Workers", href: ROUTES.browse },
      { label: "About Us", href: ROUTES.about },
      { label: "FAQs", href: ROUTES.faqs },
      { label: "Contact", href: ROUTES.contact },
    ],
    contactTitle: "Contact Us",
    address: "Addis Ababa, Ethiopia",
    legalLabel: "Legal",
    privacy: "Privacy Policy",
    terms: "Terms of Service",
    backToTop: "Back to top",
    rights: (year: number) => `© ${year} Digital Workers. All rights reserved.`,
  },
} as const;

export const BROWSE_TEXT = {
  title: "Browse Workers",
  description: "Search by profession and location, and compare profiles for free.",
  breadcrumbLabel: "Breadcrumb",
  banner: {
    // "Skilled", not "Verified": pending workers are listed too (spec 0003).
    title: "Browse Skilled Professionals",
    subtitle: "Find the right worker for your needs",
    text: "Search, filter and compare skilled and trusted professionals in Ethiopia.",
    tagline: "Trusted Professionals, Better Life",
  },
  filters: {
    title: "Filter Results",
    formLabel: "Filter workers",
    activeCount: (n: number) => `${n} active`,
    searchLabel: "Search by name or profession",
    searchPlaceholder: "Name or profession…",
    categoryLegend: "Profession Category",
    categoryCount: (n: number) => `(${n})`,
    categoryCountLabel: (n: number) => `${n} ${n === 1 ? "worker" : "workers"}`,
    locationLabel: "Location",
    locationPlaceholder: "All locations",
    experienceLabel: "Experience",
    experiencePlaceholder: "Any experience",
    experienceOption: (years: number) => `${years}+ ${years === 1 ? "year" : "years"}`,
    availabilityLabel: "Availability",
    availabilityPlaceholder: "Any time",
    verificationLegend: "Verification",
    verifiedLabel: "Verified only",
    apply: "Apply Filters",
    clear: "Clear All",
  },
  results: {
    count: (n: number) => `${n} ${n === 1 ? "professional" : "professionals"}`,
    showing: (from: number, to: number, total: number) =>
      total === 0
        ? "No professionals found"
        : `Showing ${from}–${to} of ${total} ${total === 1 ? "professional" : "professionals"}`,
    loading: "Loading workers…",
    activeFiltersLabel: "Active filters",
    removeFilter: (label: string) => `Remove filter: ${label}`,
    searchChip: (q: string) => `“${q}”`,
    verifiedChip: "Verified only",
    experienceChip: (years: number) => `${years}+ ${years === 1 ? "year" : "years"} exp.`,
  },
  sort: {
    label: "Sort by:",
    apply: "Apply",
    options: [
      { value: "recommended", label: "Recommended" },
      { value: "experience", label: "Most experienced" },
      { value: "price-low", label: "Price: low to high" },
      { value: "price-high", label: "Price: high to low" },
    ],
  },
  view: {
    label: "Layout",
    grid: "Grid view",
    list: "List view",
  },
  empty: {
    noMatchTitle: "No workers match your filters",
    noMatchText: "Try a different profession or location, or clear the filters.",
    noWorkersTitle: "No worker profiles yet",
    noWorkersText:
      "Our team is adding verified professionals. Please check back soon.",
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
  about: (name: string) => `About ${name}`,
  skills: "Skills",
  verifiedMark: "Verified",
  yearsExp: (years: number) =>
    years < 1 ? "Under 1 year exp." : `${years} ${years === 1 ? "year" : "years"} exp.`,
  skillsAndLanguages: "Skills & Languages",
  highlights: {
    label: "Profile highlights",
    verified: { title: "Verified Professional", text: "by Digital Workers" },
    pending: { title: "Verification in progress", text: "by Digital Workers" },
    experience: (years: number) =>
      years < 1 ? "Less than 1 year experience" : `${years} ${years === 1 ? "year" : "years"} experience`,
  },
  keyInfo: {
    title: "Key Information",
    experience: (years: number) =>
      `Experience: ${years < 1 ? "less than 1 year" : `${years} ${years === 1 ? "year" : "years"}`}`,
    languages: (list: string) => `Languages: ${list}`,
    availability: (value: string) => `Availability: ${value}`,
    location: (value: string) => `Location: ${value}`,
  },
  share: {
    title: "Share This Profile",
    text: (name: string, profession: string) => `${name}, ${profession} on ${SITE.name}:`,
    whatsapp: "Share on WhatsApp",
    telegram: "Share on Telegram",
    copy: "Copy link",
    copied: "Link copied",
    copyFailed: "Couldn't copy the link",
  },
  contact: {
    title: "Unlock Contact",
    unlockedTitle: "Contact details",
    intro: (name: string) => `Get ${name}'s phone number and contact directly.`,
    footer: "Shown only after confirmed payment",
    priceLabel: "Contact unlock price",
    phoneLabel: "Phone number",
    phoneHidden: "Hidden until unlocked",
    unlock: "Unlock Contact",
    pending: "Checking…",
    loginFirst: "You'll be asked to log in or create an account first.",
    unavailableTitle: "Payments are not available yet",
    accountsUnavailable: "Accounts and unlocking are not available yet. You can keep browsing for free.",
    unlockedLabel: "Unlocked",
    unlockedText: "You unlocked this contact. It stays in your account.",
    call: (phone: string) => `Call ${phone}`,
    access: {
      missing: {
        title: "Phone number unavailable",
        text: "You unlocked this contact, but the number is being updated. Please check back later.",
      },
      "rate-limited": {
        title: "Too many contact views",
        text: "Please wait a while before viewing more contacts.",
      },
      error: {
        title: "Couldn't load contact details",
        text: "Please refresh the page to try again.",
      },
    },
  },
  similar: {
    title: "Similar Professionals",
    viewAll: "View All",
  },
  notFound: {
    title: "Worker not found",
    text: "This profile doesn't exist or is no longer listed.",
    browse: "Browse workers",
  },
} as const;

export const AUTH_TEXT = {
  unavailableTitle: "Accounts are not available yet",
  unavailableText: "Customer sign-in will open soon. You can keep browsing profiles for free.",
  pending: "Please wait…",
  fields: {
    fullName: "Full name",
    email: "Email address",
    password: "Password",
    newPassword: "New password",
    confirmPassword: "Confirm new password",
    passwordHint: (min: number) => `At least ${min} characters.`,
  },
  fieldErrors: {
    required: "This field is required.",
    emailInvalid: "Enter a valid email address, like name@example.com.",
    nameTooLong: "Use 80 characters or fewer.",
    passwordTooShort: "Use at least 8 characters.",
    passwordTooLong: "Use a shorter password (72 bytes at most).",
    passwordMismatch: "The passwords do not match.",
  },
  errors: {
    fixFields: "Please fix the highlighted fields.",
    invalidCredentials: "The email or password is incorrect.",
    emailNotConfirmed:
      "Please confirm your email address first. Check your inbox for the link we sent.",
    rateLimited: "Too many attempts. Please wait a few minutes and try again.",
    weakPassword: "Choose a stronger password that is harder to guess.",
    samePassword: "Choose a password different from your current one.",
    generic: "Something went wrong. Please try again.",
    linkInvalid: "That link is invalid or has expired. Please request a new one.",
    sessionExpired: "Your session has expired. Please log in again.",
  },
  /** Left-hand photo panel on /login and /signup (spec 0006). */
  panel: {
    benefitsLabel: "What your account lets you do",
    benefits: [
      { icon: "lock", label: "Access Purchased Contacts" },
      { icon: "heart", label: "Save Favorite Workers" },
      { icon: "history", label: "View Purchase History" },
      { icon: "settings", label: "Manage Your Account" },
    ],
    tagline: ["Trusted Professionals.", "A Better Life"],
  },
  tabsLabel: "Sign in or create an account",
  /** Under the hero. Every claim is true today; see heroTrustItems. */
  trustLabel: "Why customers trust us",
  trustFallbackFirst: "Verified Professionals",
  login: {
    title: "Sign in",
    tab: "Sign In",
    panelTitle: "Welcome Back!",
    panelHighlight: "Sign in",
    panelRest: "to access your account",
    panelText: "Find trusted professionals, manage your purchases and favorites, and more.",
    heading: "Sign In",
    text: "Welcome back! Please sign in to continue.",
    switchPrompt: "Don't have an account?",
    switchLink: "Create Account",
    returnNotice: "Sign in to continue where you left off.",
  },
  signup: {
    title: "Create account",
    tab: "Create Account",
    panelTitle: "Join Digital Workers!",
    panelHighlight: "Create",
    panelRest: "your free account",
    panelText: "Browsing is free. An account lets you unlock worker contacts and keep them.",
    heading: "Create Account",
    text: "It takes a minute. We use your email only for your account and receipts.",
    switchPrompt: "Already have an account?",
    switchLink: "Sign In",
    returnNotice: "Create an account to continue where you left off.",
  },
} as const;

/**
 * Photo on the /login and /signup hero (spec 0006). AI-generated image
 * supplied by the project owner on 2026-12-16: not a real person and not a
 * listed worker, so it needs no model consent. Decorative only; never present
 * it as a real worker or customer. Portrait, 1024 x 1536, so both faces fit
 * between the text and the auth card.
 */
export const AUTH_PHOTO: { src: string; alt: string; credit: string } | null = {
  src: "/images/auth-caregiver-with-toddler.webp",
  alt: "",
  credit: "AI-generated illustration supplied by the Digital Workers team",
};

/**
 * Wording inside Clerk's own sign in and sign up forms (ClerkProvider
 * `localization`), so it stays with the rest of the UI text.
 */
export const CLERK_TEXT = {
  dividerText: "or continue with",
  socialButtonsBlockButton: "Continue with {{provider|titleize}}",
  formFieldInputPlaceholder__emailAddress: "Email address",
  formFieldInputPlaceholder__password: "Password",
  formFieldInputPlaceholder__signUpPassword: "Create a password",
  formFieldInputPlaceholder__firstName: "First name",
  formFieldInputPlaceholder__lastName: "Last name",
  formFieldInputPlaceholder__username: "Username",
  formFieldInputPlaceholder__phoneNumber: "Phone number",
} as const;

export const ACCOUNT_TEXT = {
  title: "My account",
  loading: "Loading your account…",
  greeting: (name: string) => (name ? `Hello, ${name}` : "Hello"),
  nav: {
    label: "Account sections",
    dashboard: "Dashboard",
    favorites: "My Favorites",
    contacts: "My Contacts",
    purchases: "Purchase History",
    profile: "My Profile",
    settings: "Settings",
    logout: "Logout",
    openMenu: "Open account menu",
    closeMenu: "Close account menu",
    menu: "Menu",
  },
  /** Handwritten tagline at the bottom of the sidebar (Caveat). */
  tagline: ["Trusted Professionals.", "A Better Life."],
  userMenu: {
    label: (name: string) => (name ? `Account menu for ${name}` : "Account menu"),
    fallbackName: "My account",
  },
  overview: {
    title: "Dashboard",
    welcome: (name: string) => (name ? `Welcome back, ${name}!` : "Welcome back!"),
    intro: "Manage your workers, contacts and account all in one place.",
    statsLabel: "Your account at a glance",
    stats: {
      contacts: "Purchased Contacts",
      saved: "Saved Workers",
      purchases: "Total Purchases",
      spent: "Total Spent",
      unknown: "Not available",
    },
    banner: {
      title: "Find the Right Professional for Your Needs",
      text: "Browse our verified workers and unlock their contact easily.",
      cta: "Browse Workers",
    },
    viewAll: "View All",
    viewAllHistory: "View All History",
    contactsTitle: "My Purchased Contacts",
    favoritesTitle: "My Favorite Workers",
    purchasesTitle: "Recent Purchase History",
    help: {
      title: "Need Help?",
      text: "Questions about a purchase? We're here to help.",
      cta: "Contact Us",
    },
  },
  favorites: {
    title: "My Favorites",
    text: "Workers you saved. Only you can see this list.",
    count: (n: number) => `${n} saved ${n === 1 ? "worker" : "workers"}`,
    emptyTitle: "No favorite workers yet",
    emptyText: "Tap the heart on a worker's profile to save them here.",
    viewProfile: "View Profile",
    viewProfileOf: (name: string) => `View profile of ${name}`,
    save: (name: string) => `Save ${name} to favorites`,
    remove: (name: string) => `Remove ${name} from favorites`,
    errors: {
      "rate-limited": "Too many changes in a short time. Please try again later.",
      full: "Your favorites list is full (200 workers). Remove one to save another.",
      "not-available": "This worker is no longer available.",
      error: "Couldn't update your favorites. Please try again.",
    },
    pageTitle: "My Favorites & Comparison",
    pageText: "Compare your saved professionals to find the best match.",
    summary: (n: number) => `${n} Favorite ${n === 1 ? "Worker" : "Workers"}`,
    summaryText: "Save more professionals for later",
    savedTitle: (n: number) => `My Saved Workers (${n})`,
    searchLabel: "Search saved workers",
    searchPlaceholder: "Name or profession",
    search: "Search",
    sortLabel: "Sort by:",
    sortOptions: [
      { value: "recent", label: "Most Recent" },
      { value: "name", label: "Name: A to Z" },
      { value: "experience", label: "Most Experience" },
      { value: "price-low", label: "Price: low to high" },
      { value: "price-high", label: "Price: high to low" },
    ],
    matches: (n: number, q: string) => `${n} ${n === 1 ? "match" : "matches"} for “${q}”`,
    noMatchTitle: "No saved workers match",
    noMatchText: (q: string) => `Nothing in your favorites matches “${q}”.`,
    clearSearch: "Clear search",
    clearAll: "Clear All",
    clearAllQuestion: (n: number) => `Remove all ${n} saved ${n === 1 ? "worker" : "workers"}?`,
    clearAllNote: "Contacts you unlocked stay in your account.",
    clearAllConfirm: "Remove all",
    cancel: "Cancel",
    priceLabel: "Contact unlock price",
    unlock: "Unlock Contact",
    unlockOf: (name: string) => `Unlock Contact of ${name}`,
    viewContact: "View Contact",
    viewContactOf: (name: string) => `View Contact of ${name}`,
  },
  compare: {
    title: "Compare Workers",
    text: "Select up to 3 workers to compare their details side by side.",
    add: "Compare",
    addOf: (name: string) => `Compare ${name}`,
    added: "Selected",
    addedOf: (name: string) => `Selected. Remove ${name} from comparison`,
    removeOf: (name: string) => `Remove ${name} from comparison`,
    full: "You've selected 3 workers, the most you can compare. Remove one to add another.",
    clear: "Clear Selection",
    selected: (n: number) => `Selected Workers (${n}/3)`,
    none: "No workers selected yet.",
    now: "Compare Now",
    needTwo: "Select at least 2 workers to compare.",
    prompt: "Pick two or three saved workers, then choose Compare Now.",
    ready: "Choose Compare Now to see them side by side.",
    caption: "Selected workers side by side",
    detail: "Detail",
    rows: {
      profession: "Profession",
      experience: "Experience",
      location: "Location",
      skills: "Skills",
      languages: "Languages",
      availability: "Availability",
      price: "Contact price",
      actions: "Next step",
    },
    experience: (years: number) =>
      years < 1 ? "Under 1 year" : `${years} ${years === 1 ? "year" : "years"}`,
    notListed: "Not listed",
    tipLabel: "Tip:",
    tip: "Save your favorite workers to easily find them later, or compare them to make the best choice.",
    learnMore: "Learn More",
    learnMoreLabel: "Learn More about saving and comparing workers",
  },
  contactActions: {
    call: "Call",
    callLabel: (name: string, number: string) => `Call ${name} on ${number}`,
    copy: "Copy",
    copyLabel: (name: string) => `Copy ${name}'s phone number`,
    copyNumber: "Copy number",
    copied: "Number copied",
    copyFailed: "Couldn't copy. Select the number and copy it instead.",
    more: (name: string) => `More actions for ${name}`,
    verified: "Verified",
  },
  purchaseTable: {
    caption: "Your most recent payments",
    worker: "Worker",
    profession: "Profession",
    status: "Status",
    action: "Action",
    viewDetails: "View Details",
    viewDetailsOf: (name: string, date: string) => `View details of the payment for ${name} on ${date}`,
  },
  purchaseDetail: {
    title: "Payment details",
    back: "Purchase History",
    worker: "Worker",
    date: "Date",
    amount: "Amount",
    status: "Status",
    reference: "Payment reference",
    referenceHint: "Quote this reference if you contact us about this payment.",
    copyReference: "Copy reference",
    copied: "Reference copied",
    openContact: "Go to My Contacts",
    noAccess: "This payment did not give access to a contact.",
    notFoundTitle: "Payment not found",
    notFoundText: "We couldn't find this payment in your account.",
  },
  details: "Account details",
  name: "Name",
  email: "Email",
  memberSince: "Member since",
  notSet: "Not set",
  nameChanged: "Your name has been updated.",
  securityPage: {
    title: "Email and password",
    heading: "Email and password",
    text: "Change your email address or password, and see where you're signed in.",
    back: "Back to my account",
  },
  editName: "Edit name",
  security: "Email and password",
  signOut: "Log out",
  browse: "Browse workers",
  listError: {
    title: "Couldn't load this list",
    text: "Please refresh the page or try again in a few minutes.",
  },
  contacts: {
    title: "Unlocked contacts",
    intro: "Workers whose contacts you unlocked. They stay in your account.",
    count: (n: number) => `${n} ${n === 1 ? "contact" : "contacts"}`,
    emptyTitle: "No unlocked contacts yet",
    emptyText:
      "Workers whose contacts you unlock will appear here, and they stay in your account. Unlocking opens once payments are available.",
    unlockedOn: (date: string) => `Unlocked ${date}`,
    phoneLabel: "Phone",
    call: (number: string) => `Call ${number}`,
    viewProfile: "View profile",
    viewProfileOf: (name: string) => `View profile of ${name}`,
    hiddenProfile: "This profile is no longer public. You keep the contact.",
    phoneMissing: "The number is being updated. Please check back later.",
    rateLimitedTitle: "Too many contact views",
    rateLimitedText: "Please wait a while before viewing your contacts again.",
  },
  purchases: {
    title: "Purchase history",
    text: "Every payment you have made for a worker contact.",
    count: (n: number) => `${n} ${n === 1 ? "payment" : "payments"}`,
    emptyTitle: "No purchases yet",
    emptyText:
      "Payments for worker contacts will appear here. Unlocking opens once payments are available.",
    date: "Date",
    amount: "Amount",
    reference: "Reference",
    removedWorker: "Worker no longer listed",
    statuses: {
      pending: "Pending",
      succeeded: "Paid",
      failed: "Failed",
      cancelled: "Cancelled",
      refunded: "Refunded",
    },
  },
  profile: {
    title: "Edit name",
    heading: "Edit your name",
    text: "This is the name shown on your account.",
    submit: "Save name",
    back: "Back to my account",
  },
} as const;

export const ADMIN_TEXT = {
  label: "Admin",
  loading: "Loading…",
  nav: {
    label: "Admin sections",
    overview: "Overview",
    workers: "Workers",
    categories: "Categories",
    customers: "Customers",
    payments: "Payments",
  },
  verification: {
    pending: "Pending",
    verified: "Verified",
    rejected: "Rejected",
    suspended: "Suspended",
  },
  listing: {
    listed: "Listed",
    hidden: "Hidden",
  },
  availability: {
    "full-time": "Full-time",
    "part-time": "Part-time",
    "live-in": "Live-in",
    flexible: "Flexible",
  },
  paymentStatuses: {
    pending: "Pending",
    succeeded: "Paid",
    failed: "Failed",
    cancelled: "Cancelled",
    refunded: "Refunded",
  } as Record<string, string>,
  overview: {
    title: "Overview",
    text: "Workers, categories and recent activity on Digital Workers.",
    stats: {
      totalWorkers: "Workers",
      listedWorkers: "Listed publicly",
      verifiedWorkers: "Verified",
      pendingWorkers: "Awaiting verification",
      activeCategories: "Active categories",
      totalCustomers: "Customer accounts",
    },
    recentWorkers: "Recently added workers",
    failedJobs: {
      title: "Background jobs that failed",
      text: "These clean-up jobs stopped after 8 tries. The photo may still be stored or cached. Check the R2 and Cloudflare settings, then retry them in the database.",
      kind: { r2_delete_public: "Delete worker photo" } as Record<string, string>,
      attempts: (n: number) => `${n} tries`,
      lastTry: (date: string) => `Last try ${date}`,
      noError: "No error message",
    },
    recentPayments: "Recent payments",
    noWorkers: "No workers yet. Add the first one to start building the directory.",
    noPayments: "No payments yet. Payments appear here once a payment provider is connected.",
    deletedWorker: "Deleted worker",
    viewAll: "View all workers",
    viewAllPayments: "View all payments",
    viewPayment: (worker: string) => `Payment details for ${worker}`,
    addWorker: "Add worker",
  },
  workers: {
    title: "Workers",
    text: "Create, verify and hide worker profiles. Hidden profiles are not shown to the public.",
    add: "Add worker",
    count: (n: number) => (n === 1 ? "1 worker" : `${n.toLocaleString("en-US")} workers`),
    filtersLabel: "Filter workers",
    search: "Search",
    searchPlaceholder: "Name or profession",
    status: "Status",
    allStatuses: "All statuses",
    category: "Category",
    allCategories: "All categories",
    apply: "Apply filters",
    clear: "Clear",
    emptyTitle: "No workers yet",
    emptyText: "Add a worker profile to get started. Profiles stay hidden until you list them.",
    noMatchTitle: "No workers match these filters",
    noMatchText: "Try a different search, or clear the filters.",
    edit: (name: string) => `Edit ${name}`,
    experience: (years: number) => (years === 1 ? "1 year" : `${years} years`),
    phoneOnFile: "Phone on file",
    noPhone: "No phone number",
    newTitle: "Add a worker",
    newText: "Create the profile first, then add a photo. The profile stays hidden until you list it.",
    editTitle: "Edit worker",
    back: "Back to workers",
    created: "Worker created. You can add a photo below.",
    saved: "Changes saved.",
    deleted: "Worker deleted.",
    purchases: (n: number) =>
      n === 1 ? "1 customer has unlocked this contact." : `${n} customers have unlocked this contact.`,
  },
  form: {
    sections: {
      profile: "Profile",
      details: "Details",
      contact: "Phone number",
      listing: "Price and listing",
    },
    displayName: "Display name",
    displayNameHint: "The name customers see. Use the name the worker approved, for example \"Abebe K.\".",
    profession: "Profession",
    professionPlaceholder: "For example: Driver",
    category: "Category",
    categoryPlaceholder: "Choose a category",
    location: "Location",
    locationPlaceholder: "For example: Addis Ababa",
    yearsExperience: "Years of experience",
    bio: "About",
    bioHint: "A short, factual description. Up to 2,000 characters.",
    skills: "Skills",
    skillsHint: "Separate with commas. Up to 20.",
    languages: "Languages",
    languagesHint: "Separate with commas. Up to 10.",
    availability: "Availability",
    verificationStatus: "Verification status",
    verificationHint: "Mark as verified only after checking the worker's identity and references.",
    phone: "Phone number",
    phoneHint:
      "Shown only to customers who unlock the contact. Use +251… or a local number like 0911 234 567. Leave empty to remove it.",
    unlockPrice: "Contact unlock price (ETB)",
    unlockPriceHint: "Between ETB 1 and ETB 1,000,000. New purchases are charged this price.",
    consent: "The worker agreed to be listed on Digital Workers",
    consentHint: "Turning this off hides the profile and clears the recorded consent.",
    consentRecorded: (date: string) => `Consent recorded on ${date}.`,
    isListed: "Show this profile publicly",
    isListedHint: "Needs the worker's consent.",
    create: "Create worker",
    save: "Save changes",
    pending: "Saving…",
  },
  photo: {
    title: "Photo",
    text: "Upload a photo only with the worker's consent. JPG, PNG or WebP. It is resized and saved as WebP, and location data is removed.",
    alt: (name: string) => `Photo of ${name}`,
    none: "No photo yet.",
    label: "Choose a photo",
    upload: "Upload photo",
    remove: "Remove photo",
    pending: "Uploading…",
    preparing: "Preparing photo…",
    uploadFailed: "The photo could not be uploaded. Please try again.",
    unavailable: "Photo uploads are not set up yet.",
    hiddenNote: "Hidden profiles can't have a photo. Show the profile first to add one.",
    uploaded: "Photo updated.",
    removed: "Photo removed.",
  },
  danger: {
    title: "Delete worker",
    text: "Deleting removes the profile and phone number permanently. To take a profile off the site but keep it, hide it instead.",
    blocked:
      "This worker cannot be deleted because customers have unlocked the contact and keep access to it. Hide the profile instead.",
    confirm: "I understand this cannot be undone",
    delete: "Delete worker",
    pending: "Deleting…",
  },
  categories: {
    title: "Categories",
    text: "Categories group workers on the site. Inactive categories are hidden from the public.",
    addTitle: "Add a category",
    name: "Name",
    slug: "Link name",
    slugHint: "Used in links, for example /browse?category=house-cleaners. Leave empty to make one from the name. It cannot be changed later.",
    sortOrder: "Order",
    sortOrderHint: "Lower numbers come first.",
    isActive: "Active",
    active: "Active",
    inactive: "Inactive",
    create: "Add category",
    save: "Save",
    delete: "Delete",
    deleteLabel: (name: string) => `Delete ${name}`,
    pending: "Saving…",
    created: "Category added.",
    saved: "Category saved.",
    deleted: "Category deleted.",
    empty: "No categories yet.",
    listLabel: "Existing categories",
  },
  customers: {
    title: "Customers",
    text: "Customer accounts, what they bought, and whether they can unlock contacts.",
    count: (n: number) => (n === 1 ? "1 customer" : `${n.toLocaleString("en-US")} customers`),
    filtersLabel: "Filter customers",
    search: "Search",
    searchPlaceholder: "Name or email",
    status: "Status",
    allStatuses: "All accounts",
    statuses: { active: "Active", disabled: "Disabled" },
    apply: "Apply filters",
    clear: "Clear",
    emptyTitle: "No customers yet",
    emptyText: "Customer accounts appear here once people sign up.",
    noMatchTitle: "No customers match these filters",
    noMatchText: "Try a different search, or clear the filters.",
    unnamed: "Unnamed customer",
    view: (name: string) => `View ${name}`,
    joined: (date: string) => `Joined ${date}`,
    deleted: (date: string) => `Account deleted ${date}`,
    unlocks: (n: number) => (n === 1 ? "1 contact unlocked" : `${n} contacts unlocked`),
    back: "Back to customers",
    detailTitle: "Customer",
    stats: {
      unlocks: "Contacts unlocked",
      payments: "Payments",
      paid: "Total paid",
    },
    email: "Email",
    joinedLabel: "Joined",
    deletedLabel: "Account deleted",
    payments: {
      title: "Payments",
      empty: "No payments yet. Payments appear here once a payment provider is connected.",
      reference: (provider: string, ref: string) => `${provider} · ${ref}`,
      unlocked: "Contact unlocked",
      deletedWorker: "Deleted worker",
    },
    access: {
      title: "Account access",
      activeText:
        "This account can unlock contacts. Disabling it stops new unlocks. Contacts it already bought stay available to the customer.",
      disabledText: (date: string) => `Disabled on ${date}. This account cannot unlock new contacts.`,
      disabledBy: (name: string) => `Disabled by ${name}.`,
      reasonLabel: "Reason",
      reason: "Reason (optional)",
      reasonHint: "For other admins. Not shown to the customer. Up to 300 characters.",
      disable: "Disable account",
      enable: "Re-enable account",
      pending: "Saving…",
      disabled: "Account disabled. It can no longer unlock contacts.",
      enabled: "Account re-enabled.",
      signInNote: "The customer can still sign in and see contacts they already unlocked.",
    },
    viewPayment: "Payment details",
  },
  payments: {
    title: "Payments",
    text: "Every contact payment, its status, and refunds. Use the status filter to find pending or failed payments.",
    count: (n: number) => (n === 1 ? "1 payment" : `${n.toLocaleString("en-US")} payments`),
    filtersLabel: "Filter payments",
    search: "Search",
    searchPlaceholder: "Reference, customer, email or worker",
    status: "Status",
    allStatuses: "All statuses",
    apply: "Apply filters",
    clear: "Clear",
    emptyTitle: "No payments yet",
    emptyText: "Payments appear here once a payment provider is connected and customers start unlocking contacts.",
    noMatchTitle: "No payments match these filters",
    noMatchText: "Try a different search, or clear the filters.",
    unnamed: "Unnamed customer",
    deletedCustomer: "Deleted account",
    deletedWorker: "Deleted worker",
    view: (worker: string, amount: string) => `View payment: ${worker}, ${amount}`,
    reference: (provider: string, ref: string) => `${provider} · ${ref}`,
    needsReview: "Needs review",
    received: "Amount received",
    /** Why a verified payment needs an admin (payments.issue, migration 0013). */
    issues: {
      amount_mismatch: "The amount received is not the price. No contact was unlocked. Return the money to the customer.",
      currency_mismatch: "The payment was not in ETB. No contact was unlocked. Return the money to the customer.",
      mode_mismatch: "The provider reported a different mode (test or live) from this payment. No contact was unlocked.",
      transaction_reused: "The provider's transaction was already used by another payment. No contact was unlocked.",
      duplicate_payment: "The customer had already unlocked this contact, so this second payment should be refunded.",
      recipient_missing: "The customer or the worker was deleted before the payment finished. Refund the customer.",
    } as Record<string, string>,
    issueUnknown: "This payment needs to be checked.",
    access: {
      unlocked: "Contact unlocked",
      revoked: "Access removed",
      none: "No contact unlocked",
    },
    back: "Back to payments",
    detailTitle: "Payment",
    amount: "Amount",
    details: "Details",
    provider: "Provider",
    providerReference: "Provider reference",
    created: "Started",
    succeeded: "Paid",
    refunded: "Refunded",
    updated: "Last changed",
    customer: "Customer",
    worker: "Worker",
    contact: "Contact access",
    contactUnlocked: (date: string) => `Unlocked on ${date}. The customer can see this worker's phone number.`,
    contactRevoked: (date: string) => `Access removed on ${date}. The customer can no longer see the phone number.`,
    contactNone: "No contact purchase was recorded for this payment.",
    refund: {
      title: "Refund",
      recordedTitle: "Refund recorded",
      recordedOn: (date: string, by: string | null) => (by ? `Recorded on ${date} by ${by}.` : `Recorded on ${date}.`),
      amount: "Amount refunded",
      reasonLabel: "Reason",
      referenceLabel: "Reference",
      accessRevoked: "The customer's access to this contact was removed.",
      accessKept: "The customer kept access to this contact.",
      notRefundable: "Only paid payments can be refunded.",
      noProviderNote:
        "No payment provider is connected yet, so this form sends no money. Pay the customer back first, then record the refund here.",
      amountNote: (amount: string) => `The full amount, ${amount}, is recorded. Partial refunds are not supported.`,
      reason: "Reason",
      reasonHint: "For other admins. Up to 500 characters.",
      reference: "Transfer or receipt reference (optional)",
      referenceHint: "How the money went back, for example a bank transfer number.",
      revokeAccess: "Remove the customer's access to this contact",
      revokeAccessHint:
        "Leave this clear to let the customer keep the phone number. If you remove access, the customer can buy the contact again later.",
      confirmReturned: (amount: string) => `I have returned ${amount} to the customer`,
      submit: "Record refund",
      pending: "Recording…",
      recorded: "Refund recorded.",
      recordedRevoked: "Refund recorded and the customer's access removed.",
    },
  },
  fieldErrors: {
    required: "This field is required.",
    tooLong: "This is too long.",
    invalidNumber: "Enter a whole number in the allowed range.",
    priceRange: "Enter a price between ETB 1 and ETB 1,000,000.",
    invalidChoice: "Choose one of the options.",
    tooMany: "Too many items.",
    itemTooLong: "Keep each item under 40 characters.",
    invalidPhone: "Enter a valid phone number, for example +251911234567.",
    consentRequired: "Record the worker's consent before listing the profile.",
    invalidLocation: "Use a location name with letters A–Z.",
    photoType: "Use a JPG, PNG or WebP image.",
    photoSize: "The photo must be 25 MB or smaller.",
    slugFormat: "Use lowercase letters, numbers and hyphens.",
    confirmReturned: "Confirm that you have returned the money before recording the refund.",
  },
  errors: {
    fixFields: "Please fix the highlighted fields.",
    generic: "Something went wrong. Please try again.",
    unavailable: "The database is not configured, so admin tools are unavailable.",
    forbidden: "Only admins can do this.",
    notFound: "This item no longer exists.",
    hasPurchases: "Customers have unlocked this contact, so it cannot be deleted. Hide the profile instead.",
    consentRequired: "Record the worker's consent before listing the profile.",
    invalidPhone: "Enter a valid phone number, for example +251911234567.",
    duplicate: "A category with this link name already exists.",
    inUse: "This category still has workers. Move them to another category first.",
    notCustomer: "Only customer accounts can be disabled.",
    notRefundable: "This payment can no longer be refunded. It may have been refunded already. Refresh the page.",
    photoNotForWorker: "That photo doesn't belong to this worker. Please upload it again.",
    workerHidden: "Hidden profiles can't have a photo. Show the profile first.",
    invalid: "Some values are not allowed. Check the form and try again.",
    loadTitle: "Could not load this page",
    loadText: "Please refresh the page. If it keeps happening, check the database connection.",
  },
} as const;

/**
 * Text for the simple information pages (spec 0002). Every statement
 * describes how the platform works today. Privacy and Terms are plain
 * language drafts until the owner approves the final text.
 */
export type PageSection = { heading: string; paragraphs: readonly string[] };

export const PAGES_TEXT = {
  draftTitle: "Draft",
  draftText: "This page is a draft and is under review. The final text may change.",
  lastUpdated: (date: string) => `Last updated: ${date}`,
  about: {
    metaTitle: "About Us",
    title: "About Digital Workers",
    intro:
      "Digital Workers helps households and businesses in Ethiopia find skilled, reliable professionals.",
    sections: [
      {
        heading: "What we do",
        paragraphs: [
          "We list nannies, drivers, delivery workers, houseworkers, chefs, tutors, caregivers and other professionals, so you can compare them in one place.",
          "Our team adds every worker profile. Workers do not create their own accounts, and each worker has agreed to be listed.",
        ],
      },
      {
        heading: "How it works",
        paragraphs: [
          "Browsing profiles is free. You can see each worker's profession, location, experience and verification status without an account.",
          "When you find the right person, you pay once to unlock their phone number. That contact stays in your account, so you never pay for the same person twice.",
        ],
      },
      {
        heading: "What “Verified” means",
        paragraphs: [
          "A Verified badge means our team has checked the worker's information. Profiles we have not finished checking are not marked as verified.",
        ],
      },
    ] satisfies readonly PageSection[],
  },
  faqs: {
    metaTitle: "FAQs",
    title: "Frequently Asked Questions",
    intro: "Quick answers about browsing workers and unlocking contacts.",
    items: [
      {
        q: "Is browsing workers free?",
        a: "Yes. You can search and view every public worker profile for free, without an account.",
      },
      {
        q: "How does unlocking a contact work?",
        a: "Open a worker's profile and choose Unlock Contact. You'll be asked to log in or create an account, then pay the price shown on the profile to see the worker's phone number.",
      },
      {
        q: "Can I pay to unlock contacts today?",
        a: "Not yet. Payments are not available yet, so contacts can't be unlocked. You can keep browsing for free in the meantime.",
      },
      {
        q: "Do I keep a contact after I unlock it?",
        a: "Yes. Every contact you unlock stays in your account, and you are never charged twice for the same worker.",
      },
      {
        q: "What does “Verified” mean?",
        a: "Our team has checked the worker's information. Profiles we have not finished checking are not marked as verified.",
      },
      {
        q: "How do I save and compare workers?",
        a: "Log in and tap the heart on a worker's profile to save them. In My Favorites you can pick up to three saved workers and see their experience, skills, languages, availability and contact price side by side. Saving and comparing are free.",
      },
      {
        q: "Can workers sign up themselves?",
        a: "No. Our team adds and manages every worker profile. Workers do not have accounts.",
      },
      {
        q: "What happens if something goes wrong with a payment?",
        a: "Our team reviews payment issues and refunds case by case.",
      },
    ],
  },
  contact: {
    metaTitle: "Contact",
    title: "Contact Us",
    intro: "We're based in Addis Ababa, Ethiopia.",
    locationLabel: "Location",
    soonTitle: "Phone and email coming soon",
    soonText: "We'll list our phone number and email address here once our support line is ready.",
  },
  privacy: {
    metaTitle: "Privacy Policy",
    title: "Privacy Policy",
    intro: "How Digital Workers handles your information.",
    sections: [
      {
        heading: "What we store",
        paragraphs: [
          "For customers: your name, email address, the contacts you unlock and your payment records.",
          "For workers: the profile details shown on the site, their phone number, and a record that they agreed to be listed.",
        ],
      },
      {
        heading: "How phone numbers are protected",
        paragraphs: [
          "Worker phone numbers are never shown on public pages. Only customers who unlocked a contact, and our team, can see it.",
        ],
      },
      {
        heading: "Your choices",
        paragraphs: [
          "You can update your name and password from your account at any time. Workers can ask our team to hide or delete their profile.",
        ],
      },
    ] satisfies readonly PageSection[],
  },
  terms: {
    metaTitle: "Terms of Service",
    title: "Terms of Service",
    intro: "The basic rules for using Digital Workers.",
    sections: [
      {
        heading: "Using the site",
        paragraphs: [
          "Anyone can browse worker profiles for free. You need an account to unlock a contact.",
        ],
      },
      {
        heading: "Unlocking contacts",
        paragraphs: [
          "Each unlock is paid individually at the price shown on the worker's profile, in Ethiopian Birr. An unlocked contact stays in your account.",
          "Use unlocked contacts only to discuss work with that worker. Do not share or resell them.",
        ],
      },
      {
        heading: "Agreements with workers",
        paragraphs: [
          "Digital Workers helps you find and contact workers. Any work agreement is between you and the worker directly.",
        ],
      },
    ] satisfies readonly PageSection[],
  },
} as const;

/** Checkout and the payment result page (spec 0009). Every claim is true today. */
export const CHECKOUT_TEXT = {
  metaTitle: "Secure Payment",
  title: "Secure Payment",
  intro: "Complete your payment to unlock this professional's contact information.",
  introUnavailable: "Review the contact and its price.",
  loading: "Loading checkout",
  stepsLabel: "Checkout progress",
  steps: { summary: "Order Summary", method: "Payment Method", confirmation: "Confirmation" },
  stepDone: "Completed:",
  workerLabel: "Selected worker",
  fee: "Contact Unlock Fee",
  location: "Location",
  experience: "Experience",
  methodTitle: "Select Payment Method",
  unavailableTitle: "Payments are not available yet",
  unavailableText: "You have not been charged. Unlocking will open once payments are available.",
  howTitle: "How payment works",
  how: [
    "Choose how you want to pay.",
    "Pay on the payment provider's own page.",
    "Come back here to see the phone number once the payment is confirmed.",
  ],
  protectedTitle: "How your payment is protected",
  protectedText: "We confirm every payment with the provider before showing the number.",
  orderTitle: "Order Summary",
  total: "Total Amount",
  pay: "Pay Now",
  payUnavailable: "You can't pay yet. Payments are not available yet.",
  disabledTitle: "Your account can't unlock contacts",
  disabledText:
    "An administrator has disabled new unlocks on this account. Contacts you already unlocked stay in your account.",
  payDisabled: "New unlocks are disabled on this account.",
  factsLabel: "About unlocking a contact",
  facts: [
    "Pay once per contact",
    "Encrypted connection",
    "Stays in your account",
    "Number shown only after confirmed payment",
  ],
  backToProfile: "Back to profile",
  alreadyTitle: "You already unlocked this contact",
  alreadyText: "There is nothing to pay. The phone number is in My Contacts.",
  openContacts: "View My Contacts",
  inProgressTitle: "You already have a payment in progress",
  inProgressText: "Please don't pay again. Check what happened to it first.",
  checkPayment: "Check Payment",
  notAvailableTitle: "This contact can't be unlocked",
  notAvailableText: "This profile is no longer available for unlocking.",
  browse: "Browse Workers",
  errorTitle: "We couldn't load this checkout",
  errorText: "You have not been charged. Please try again in a moment.",
  result: {
    metaTitle: "Payment status",
    loading: "Loading payment",
    reference: "Transaction Reference",
    referenceHint: "Keep this reference for your records.",
    copyReference: "Copy reference",
    copied: "Reference copied",
    amount: "Amount",
    phone: "Phone Number",
    call: "Call Now",
    checkAgain: "Check Again",
    checking: "Checking…",
    tryAgain: "Try Again",
    contactUs: "Contact Us",
    history: "Purchase History",
    states: {
      pending: {
        title: "Confirming your payment",
        text: "This can take a few minutes. Please don't pay again. You can leave this page and come back from your purchase history.",
      },
      paid: {
        title: "Payment Successful!",
        text: "You can now access the worker's contact information.",
      },
      failed: {
        title: "Payment failed",
        text: "The payment did not go through, so the contact is still locked. You can try again.",
      },
      cancelled: {
        title: "Payment cancelled",
        text: "The payment was cancelled, so the contact is still locked. You can try again.",
      },
      review: {
        title: "We're checking this payment",
        text: "Something about this payment needs to be checked by our team. Please don't pay again. Contact us and quote the reference below.",
      },
      refunded: {
        title: "Payment refunded",
        text: "This payment was refunded.",
      },
    },
  },
} as const;
