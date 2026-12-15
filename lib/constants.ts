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
  forgotPassword: "/forgot-password",
  account: "/account",
  accountPassword: "/account/password",
  accountPurchases: "/account/purchases",
  accountProfile: "/account/profile",
  /** A page of an account list, for example the purchase history. */
  accountPage: (path: string, page: number) => (page > 1 ? `${path}?page=${page}` : path),
  /** Where links in Supabase Auth emails land (see docs/auth.md). */
  authConfirm: "/auth/confirm",
  /** Log in, then come back to `next` (a same-site path). */
  loginThen: (next: string) => `/login?next=${encodeURIComponent(next)}`,
  signupThen: (next: string) => `/signup?next=${encodeURIComponent(next)}`,
  howItWorks: "/#how-it-works",
  getTheApp: "/#get-the-app",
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
    { label: "How It Works", href: ROUTES.howItWorks },
    { label: "Get the App", href: ROUTES.getTheApp },
  ],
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
    titleStart: "Find Trusted Professionals",
    titleHighlight: "Near You.",
    subtitle: SITE.description,
    panelTagline: "Your Trusted Worker Marketplace",
    trustLabel: "Why customers trust us",
    // Each statement is true of how the platform works; no invented numbers.
    // The count comes from the database (see lib/home.ts).
    verifiedCount: (n: number) => `${n} Verified ${n === 1 ? "Professional" : "Professionals"}`,
    trust: ["Profiles Checked by Our Team", "Pay Per Contact", "Unlocked Contacts Stay Yours"],
    // Shorter wording of the same statements, for the one-row strip on phones.
    verifiedCountShort: (n: number) => `${n} Verified ${n === 1 ? "Worker" : "Workers"}`,
    trustShort: ["Checked Profiles", "Pay Per Contact", "Contacts Stay Yours"],
  },
  search: {
    formLabel: "Search for workers",
    professionLabel: "Profession or name",
    professionPlaceholder: "Profession...",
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
    benefits: ["Easy Search", "Access Your Contacts", "Built for Your Phone"],
    storesLabel: "App stores",
  },
  testimonials: {
    title: "What Our Users Say",
    rating: (n: number) => `Rated ${n} out of 5`,
  },
  footer: {
    slogan: "Work Smart. Live Better.",
    description:
      "Connecting households and businesses in Ethiopia with skilled, reliable workers.",
    linksTitle: "Quick Links",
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
    locationLabel: "Location",
    locationPlaceholder: "All locations",
    verifiedLabel: "Verified workers only",
    apply: "Apply filters",
    clear: "Clear all",
  },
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
    pending: "Checking…",
    loginFirst: "You'll be asked to log in or create an account first.",
    unavailableTitle: "Payments are not available yet",
    unavailableText:
      "You can browse profiles for free. Unlocking a contact will open once payments are available.",
    accountsUnavailable: "Accounts and unlocking are not available yet. You can keep browsing for free.",
    unlockedLabel: "Unlocked",
    unlockedText: "You unlocked this contact. It stays in your account.",
    call: (phone: string) => `Call ${phone}`,
    results: {
      "payments-unavailable": {
        title: "Payments are not available yet",
        text: "You have not been charged. Unlocking will open once payments are available.",
      },
      "already-unlocked": {
        title: "You already unlocked this contact",
        text: "Loading the phone number…",
      },
      "not-available": {
        title: "This contact can't be unlocked",
        text: "This profile is no longer available for unlocking.",
      },
      "rate-limited": {
        title: "Too many attempts",
        text: "Please wait a while and try again.",
      },
      "account-disabled": {
        title: "Your account can't unlock contacts",
        text: "An administrator has disabled new unlocks on this account. Contacts you already unlocked stay in your account.",
      },
      demo: {
        title: "This is a demo profile",
        text: "Demo contacts can't be unlocked. Payments are not available yet either.",
      },
      error: {
        title: "Something went wrong",
        text: "Please try again in a moment. You have not been charged.",
      },
    },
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
  login: {
    title: "Log in",
    heading: "Welcome back",
    text: "Log in to unlock worker contacts and see the ones you already unlocked.",
    submit: "Log in",
    forgot: "Forgot your password?",
    noAccount: "New to Digital Workers?",
    toSignup: "Create an account",
    returnNotice: "Log in to continue where you left off.",
  },
  signup: {
    title: "Sign up",
    heading: "Create your account",
    text: "Browsing is free. An account lets you unlock worker contacts and keep them.",
    submit: "Create account",
    terms: "We use your email only for your account and receipts.",
    haveAccount: "Already have an account?",
    toLogin: "Log in",
    checkEmailTitle: "Check your email",
    checkEmailText: (email: string) =>
      `If ${email} can be used for a new account, we've sent a link to confirm it. Open the link to finish signing up.`,
    checkEmailHint: "Didn't get it? Check your spam folder, or try signing up again in a few minutes.",
  },
  forgot: {
    title: "Reset password",
    heading: "Reset your password",
    text: "Enter your account email and we'll send you a link to choose a new password.",
    submit: "Send reset link",
    sentTitle: "Check your email",
    sentText: (email: string) =>
      `If an account exists for ${email}, we've sent a link to reset the password. The link expires soon.`,
    back: "Back to log in",
  },
  newPassword: {
    title: "Change password",
    heading: "Choose a new password",
    text: "Use at least 8 characters. You'll stay logged in on this device.",
    submit: "Save new password",
    back: "Back to my account",
  },
} as const;

export const ACCOUNT_TEXT = {
  title: "My account",
  loading: "Loading your account…",
  greeting: (name: string) => (name ? `Hello, ${name}` : "Hello"),
  nav: {
    label: "Account sections",
    contacts: "Unlocked contacts",
    purchases: "Purchase history",
  },
  details: "Account details",
  name: "Name",
  email: "Email",
  memberSince: "Member since",
  notSet: "Not set",
  passwordChanged: "Your password has been changed.",
  nameChanged: "Your name has been updated.",
  editName: "Edit name",
  changePassword: "Change password",
  signOut: "Log out",
  browse: "Browse workers",
  listError: {
    title: "Couldn't load this list",
    text: "Please refresh the page or try again in a few minutes.",
  },
  contacts: {
    title: "Unlocked contacts",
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
    text: "Upload a photo only with the worker's consent. JPG, PNG or WebP, up to 2 MB.",
    alt: (name: string) => `Photo of ${name}`,
    none: "No photo yet.",
    label: "Choose a photo",
    upload: "Upload photo",
    remove: "Remove photo",
    pending: "Uploading…",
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
    lastSignIn: (date: string) => `Last signed in ${date}`,
    neverSignedIn: "Never signed in",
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
    lastSignInLabel: "Last signed in",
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
    photoSize: "The photo must be 2 MB or smaller.",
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
    invalid: "Some values are not allowed. Check the form and try again.",
    loadTitle: "Could not load this page",
    loadText: "Please refresh the page. If it keeps happening, check the database connection.",
  },
} as const;
