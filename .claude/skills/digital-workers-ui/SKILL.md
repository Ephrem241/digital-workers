Name

digital-workers-ui

Description

Design and implement Digital Workers website UI with its approved design system (navy and green, Manrope). Use when building or changing the landing page, worker discovery and search, worker cards and profiles, the contact unlock button and its states, customer dashboard or admin screens in the Digital Workers project.

Digital Workers UI Development Skill
Purpose

Build consistent, polished, production-quality interfaces for Digital Workers.

AGENTS.md is the source of truth for business rules, security and the build order. This skill covers how to build the UI: tokens, components, states, responsive behaviour and checks. If the two disagree, follow AGENTS.md and tell the user about the conflict.

1. Before Starting

Inspect:

AGENTS.md
The existing project structure, routes and components
app/globals.css (the design tokens) and the Tailwind setup
Installed dependencies (package.json)

Do not assume the project is empty. Reuse an existing component before creating a new one. Preserve existing functionality unless the user explicitly asks for a change.

2. Design Direction

Digital Workers should look professional, trustworthy, modern, welcoming, clean and mobile-first.

Use the approved palette: navy, emerald green, and a light slate background.

Avoid:

Generic template layouts
Excessive gradients and shadows
Radii larger than the ones in section 4
Inconsistent typography
Unnecessary animations
Fake statistics, ratings, testimonials or press logos
3. Color Tokens

The values live in ONE place: app/globals.css. Components use the token names only, never raw hex values or Tailwind palette colours (bg-emerald-500, text-gray-600, …). If the tokens don't exist yet, create them first (Tailwind CSS 4):

css
@theme {
  --color-navy: #0B2345;      /* brand, headings, navigation */
  --color-green: #07864B;     /* primary actions, links */
  --color-accent: #10B981;    /* highlights, icons, borders: never behind white text */
  --color-background: #F8FAFC;
  --color-surface: #FFFFFF;
  --color-text: #1F2937;
  --color-muted: #64748B;
  --color-border: #E2E8F0;
  --color-success: #16A34A;
  --color-warning: #F59E0B;
  --color-error: #DC2626;
}

Then use them as bg-navy, text-green, border-border, bg-surface and so on.

Contrast (WCAG AA: 4.5:1 for normal text, 3:1 for large text and icons), measured for this palette:

Use	Ratio	OK?
White on Navy	15.7	✓
White on Green (primary button)	4.65	✓
White on Error	4.8	✓
Text / Muted on Background or Surface	≥ 4.5	✓
Green as small text on Surface (white)	4.65	✓
Green as small text on Background	4.44	✗ use on white only, or make it large and bold
White on Accent	2.5	✗ use navy text
White on Success	3.3	✗ use navy text, or Success only for icons
White on Warning	2.2	✗ use navy text

So:

Primary buttons are bg-green text-white, never Accent.
A green badge (for example "Verified") is a tinted background with navy or green text plus an icon, not white text on Accent or Success.
Status is never colour alone. Always add a label or an icon with an accessible name.
4. Typography and Layout

Font: Manrope, loaded with next/font/google (self-hosted at build time) and exposed as a CSS variable. No <link> to Google Fonts.

Style	Desktop	Mobile	Weight
H1	56px	36px	Bold
H2	40px	30px	Bold or Semibold
H3	28px	24px	Semibold
H4	20px	18px	Semibold
Body	16px	16px	Regular
Small	14px	14px	Regular
Caption	12px	12px	Regular
Buttons	16px	16px	Semibold

Keep body text to about 65–75 characters per line and a line height of 1.5 to 1.6.

Layout values:

Card radius 16px, button and input radius 12px
Button height 44–48px; every touch target at least 44 × 44px
Page padding: 16px mobile, 24px tablet, 40px desktop
Maximum content width: 1280px, centred

Put these in one shared Container component and in the token file, not repeated as arbitrary values (px-[17px]).

5. Components

Create reusable, typed components for:

Navbar (with a compact mobile menu)
Container, SectionHeading
SearchBar (profession and location, with labels)
CategoryCard
WorkerCard
VerificationBadge
PriceLabel
ContactUnlockButton
EmptyState, ErrorState, skeleton loaders
AppDownloadSection
Footer

Rules:

One clear purpose per component. Typed props, no any.
Server components by default. Only the parts that need interaction (menu toggle, search inputs, unlock button) are client components, and they stay small.
Components get their data through props or from lib/services/. They never query Supabase directly.
Don't duplicate UI logic across pages. Prices are formatted with one formatEtb() helper.
6. Worker Cards and Profiles

Worker cards display:

Worker photo
Name or approved display name
Profession
Location
Experience
Verification status (VerificationBadge: icon plus text)
Contact unlock price (PriceLabel, for example "ETB 150")

Styling: white surface, 1px border, soft shadow, 16px radius, and the same image aspect ratio on every card.

Images:

Use next/image with explicit sizes.
Alt text names the person and their profession ("Almaz T., nanny in Addis Ababa").
Show a neutral avatar when there is no photo. Never use a stretched or cropped-out face.

The whole card is one link to the profile with a clear focus state. Don't nest other buttons inside a link.

Never display a worker's phone number on a public card or profile, and never put it in props, page data or demo data for a worker the customer hasn't purchased.

7. Contact Unlock UI

ContactUnlockButton shows exactly one of these states. The server decides which state applies; the browser never decides it.

State	What the customer sees
Signed out	"Unlock contact · ETB 150". Leads to sign-in, then back to this worker
Locked (signed in)	"Unlock contact · ETB 150". Starts the payment flow
Payments not available	Explains that payments are coming soon. Not clickable as a purchase. Used until a provider is integrated
Processing	"Confirming your payment…" while the backend waits for the provider's confirmation. Re-checks the server; doesn't assume success
Unlocked / already purchased	The phone number as a tel: link, plus "You unlocked this contact on <date>"
Failed or cancelled	What happened, that no charge was recorded (when true), and a retry button

Rules:

The price shown comes from the server. The amount charged is decided on the server, never sent from the browser.
The phone number is fetched from the server only after the server confirms a purchase, and only for that customer.
Never simulate payment completion, and never show an "Unlocked" state that the server hasn't confirmed.
Disable the button while a request is running, to prevent double submission. Duplicate purchases are still prevented by the database, not by the button.
Announce state changes to screen readers (aria-live="polite").
8. Lists, Search and States

Every list or search result has all of these:

Loading: skeletons the same size as the final cards, so the layout doesn't jump
Empty: "No nannies found in Bole" plus a way to widen the search
Error: a plain message and a retry button
Results: a count ("24 drivers") and, if there are many, pagination or "load more"

Search inputs have visible labels (or a visually hidden label), and the search works from the keyboard (Enter submits). Filters are kept in the URL (?category=driver&location=bole), so results can be shared and the back button works.

9. Content Honesty
Demo data lives in one file (for example lib/demo-data.ts), every record is marked as demo, and it never includes phone numbers. Demo data must not ship to production pages.
Trust indicators show real database counts or a factual statement about verification. No invented numbers.
Testimonials are hidden in production until real ones exist, published with permission.
App store badges say "Coming soon" and are not links until the user gives the real store URLs.
No placeholder links that look functional (href="#"). Either link to a real page or render plain text.
10. Responsive Implementation

Build mobile-first with responsive Tailwind utilities.

Check at 375px, 768px, 1024px and 1440px:

Mobile navigation is usable and keyboard-accessible (focus trapped in an open menu, closes with Escape)
Cards go from 1 column to 2–4 columns
Search controls stack on mobile and sit in a row on desktop
Buttons stay touch-friendly
No horizontal overflow (long names and locations wrap or truncate)
Text stays readable, and desktop layouts use the space well
11. Interaction and Animation

Use Framer Motion only when it improves the experience.

Preferred:

Subtle section entrance (short fade or rise, 200–300ms)
Small card hover effects
Smooth state transitions
Clear loading states

Avoid:

Excessive movement
Long animation delays (content must never wait for an animation to appear)
Animations that interfere with accessibility
Motion that makes the page feel slow

Respect reduced motion with useReducedMotion() or MotionConfig reducedMotion="user". Keep animated components small so the rest of the page can stay server-rendered.

12. Implementation Quality

Use:

TypeScript
Semantic HTML (one h1 per page, headings in order, nav, main, footer)
Accessible form labels and error messages linked with aria-describedby
Visible focus states (focus-visible ring in navy or green)
Reusable components and the design tokens
next/image for every photo

Do not add dependencies without a clear reason.

13. Completion Checklist

Before finishing:

[ ] Uses the tokens from globals.css, with no raw hex values or palette colours
[ ] Text and buttons meet the contrast table in section 3
[ ] Responsive at 375, 768, 1024 and 1440px, with no horizontal overflow
[ ] Loading, empty and error states exist for every list
[ ] Every button and link has a real action, or is shown as unavailable
[ ] No simulated payment, and every unlock state is decided by the server
[ ] No phone numbers in public pages, props or demo data
[ ] Keyboard navigation and focus states work
[ ] Status isn't shown by colour alone
[ ] Reduced motion is respected
[ ] No unnecessary dependencies
[ ] Existing functionality preserved
[ ] Lint, type checks and build pass
14. Final Response

When the task is complete, briefly report:

What was implemented
Which files were changed
Any remaining issues or decisions for the user
What was verified, and how (commands run, screen widths checked)

Do not claim that untested functionality works.