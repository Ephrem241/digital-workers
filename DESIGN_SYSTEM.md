# Digital Workers — Design System

Version: 1.0  
Status: Initial design specification  
Brand: Digital Workers  
Primary language: English  
Initial market: Ethiopia

---

## 1\. Design Philosophy

Digital Workers is a professional worker discovery platform.

The design must communicate:

- Trust and professionalism
- Safety and transparency
- Simplicity and ease of use
- Accessibility
- Reliability

The visual direction is modern, clean, welcoming, and mobile-first.

Use a consistent visual identity across the public website, mobile application, and admin dashboard.

### Core design principles

1. Prioritize clarity over decoration.
2. Make worker discovery easy.
3. Make contact-unlock pricing transparent.
4. Keep important actions visually obvious.
5. Use consistent spacing and component behavior.
6. Design mobile interfaces before adapting them to desktop.
7. Never sacrifice accessibility for visual appearance.

---

## 2\. Brand Identity

### Brand name

Digital Workers

### Tagline

Find Trusted Professionals Near You.

### Brand colors

Deep navy and emerald green.

### Brand personality

Professional, trustworthy, approachable, and helpful.

### Logo direction

Use a simple people-inspired symbol with a readable wordmark.

The logo must work in:

- Full horizontal format
- Compact icon format
- Website navigation
- Mobile app icon
- Admin sidebar
- Light and dark backgrounds

Do not distort the logo or change its proportions.

If official logo assets are provided, use them instead of generating a replacement.

---

## 3\. Color System

### Primary colors

| Token | Hex | Usage |
| --- | --- | --- |
| Primary Navy | #0B2345 | Brand, headings, navigation |
| Primary Green | #07864B | Primary actions, links |
| Accent Green | #10B981 | Highlights, success accents |
| Background | #F8FAFC | Main page background |
| Surface | #FFFFFF | Cards, forms, panels |
| Text | #1F2937 | Main text |
| Muted Text | #64748B | Secondary text |
| Border | #E2E8F0 | Borders, dividers |

### Extended palette

| Token | Hex | Usage |
| --- | --- | --- |
| Navy 50 | #EFF6FF | Light navy surfaces |
| Navy 100 | #DBEAFE | Soft navy highlights |
| Navy 700 | #1D4ED8 | Use only for informational accents |
| Green 50 | #F0FDF4 | Success backgrounds |
| Green 100 | #DCFCE7 | Verified badges |
| Green 700 | #15803D | Dark green text |
| Gray 50 | #F8FAFC | Light backgrounds |
| Gray 100 | #F1F5F9 | Secondary surfaces |
| Gray 200 | #E2E8F0 | Borders |
| Gray 400 | #94A3B8 | Disabled text |
| Gray 500 | #64748B | Muted text |
| Gray 700 | #334155 | Strong secondary text |
| Gray 900 | #0F172A | High-emphasis text |

### Status colors

| Status | Color | Usage |
| --- | --- | --- |
| Success | #16A34A | Successful payment, verified |
| Warning | #D97706 | Pending payment, attention |
| Error | #DC2626 | Failed payment, errors |
| Information | #2563EB | Informational messages |

### Color usage rules

- Use navy for primary brand elements and major headings.
- Use green for primary actions and meaningful success indicators.
- Use white for cards and content surfaces.
- Use light gray for page backgrounds and borders.
- Do not use green for every element.
- Do not use status colors as decorative accents.
- Maintain sufficient contrast for all text and controls.

---

## 4\. Typography

### Primary font

Manrope

Use the font through the project's existing font-loading system.

Fallback:
Arial, sans-serif

### Font weights

| Weight | Value | Usage |
| --- | --- | --- |
| Regular | 400 | Body text |
| Medium | 500 | Labels |
| Semibold | 600 | Buttons, subheadings |
| Bold | 700 | Headings |
| Extra Bold | 800 | Hero headings when appropriate |

### Type scale

| Token | Desktop | Mobile | Weight |
| --- | ---: | ---: | --- |
| Display | 64px | 40px | 700 |
| H1 | 56px | 36px | 700 |
| H2 | 40px | 30px | 700 |
| H3 | 28px | 24px | 600 |
| H4 | 20px | 18px | 600 |
| Body Large | 18px | 17px | 400 |
| Body | 16px | 16px | 400 |
| Body Small | 14px | 14px | 400 |
| Caption | 12px | 12px | 500 |

### Line heights

- Display and headings: 1.15–1.25
- Body text: 1.5
- Labels: 1.4
- Captions: 1.4

### Typography rules

- Keep hero headlines concise.
- Avoid long lines of text.
- Use sentence case for headings and buttons.
- Do not use excessive uppercase text.
- Use consistent heading hierarchy.

---

## 5\. Spacing System

Use a 4px base spacing scale.

| Token | Value |
| --- | ---: |
| space-1 | 4px |
| space-2 | 8px |
| space-3 | 12px |
| space-4 | 16px |
| space-5 | 20px |
| space-6 | 24px |
| space-8 | 32px |
| space-10 | 40px |
| space-12 | 48px |
| space-16 | 64px |
| space-20 | 80px |
| space-24 | 96px |

### Spacing guidelines

- Standard component gap: 16px
- Card internal padding: 20–24px
- Mobile card padding: 16px
- Section spacing: 64–96px desktop
- Section spacing: 40–64px mobile

Avoid inconsistent arbitrary spacing values.

---

## 6\. Layout System

### Maximum content width

1280px

### Page padding

| Screen | Horizontal padding |
| --- | ---: |
| Mobile | 16px |
| Tablet | 24px |
| Desktop | 40px |
| Large desktop | 48px |

### Grid system

- Desktop: 12 columns
- Tablet: 8 columns
- Mobile: 4 columns

### Grid gaps

- Desktop: 24px
- Tablet: 20px
- Mobile: 16px

### Breakpoints

| Breakpoint | Width |
| --- | ---: |
| Small mobile | 375px |
| Mobile | 640px |
| Tablet | 768px |
| Desktop | 1024px |
| Large desktop | 1280px |

Use Tailwind's default breakpoints unless the existing project defines a different system.

### Layout rules

- Use centered content containers.
- Avoid horizontal overflow.
- Maintain consistent section alignment.
- Keep mobile content readable and uncluttered.
- Use responsive grids rather than fixed card widths.

---

## 7\. Border Radius

| Token | Value | Usage |
| --- | ---: | --- |
| radius-sm | 6px | Small labels |
| radius-md | 8px | Compact controls |
| radius-lg | 12px | Buttons and inputs |
| radius-xl | 16px | Cards |
| radius-2xl | 24px | Large feature sections |
| radius-full | 9999px | Pills and avatars |

Use consistent radii across the application.

Avoid excessive rounding on large containers.

---

## 8\. Shadows and Elevation

| Token | Value | Usage |
| --- | --- | --- |
| shadow-sm | 0 1px 2px rgba(15,23,42,.05) | Inputs, small cards |
| shadow-md | 0 4px 12px rgba(15,23,42,.08) | Worker cards |
| shadow-lg | 0 12px 32px rgba(15,23,42,.12) | Modals, dropdowns |

Use shadows sparingly.

Cards should primarily be distinguished by spacing, background, and borders.

Avoid heavy shadows.

---

## 9\. Buttons

### Primary button

- Background: Primary Green
- Text: White
- Font weight: 600
- Height: 48px
- Horizontal padding: 24px
- Radius: 12px

Hover:
Use a darker green.

Focus:
Visible focus ring.

Disabled:
Muted background and text.

### Secondary button

- Background: Green 50
- Text: Green 700
- Height: 48px
- Radius: 12px

### Outline button

- Background: Transparent
- Border: 1px solid Primary Green
- Text: Primary Green

### Button sizes

| Size | Height |
| --- | ---: |
| Small | 36px |
| Medium | 44px |
| Large | 48px |

### Button rules

- Buttons must have clear labels.
- Use action-oriented text.
- Avoid ambiguous labels such as "Click here."
- Show loading states during asynchronous operations.
- Do not simulate successful payments.

---

## 10\. Form Elements

### Inputs

- Height: 48px
- Border: 1px solid Border
- Radius: 12px
- Padding: 12–16px
- Font size: 16px

### Input states

Default:
White background and gray border.

Focus:
Green border and visible focus ring.

Error:
Red border and error message.

Disabled:
Muted background and text.

### Search fields

Include:

- Search icon
- Descriptive placeholder
- Clear input behavior
- Optional profession selector
- Optional location selector

### Form rules

- Every input must have an accessible label.
- Do not rely only on placeholder text.
- Display validation errors clearly.
- Preserve user input after validation errors.

---

## 11\. Cards

### Standard card

- Background: White
- Border: 1px solid #E2E8F0
- Radius: 16px
- Padding: 24px
- Shadow: Small or medium

### Worker card

Must display:

- Profile image
- Name or display name
- Profession
- Location
- Experience
- Verification status
- Contact unlock price
- Unlock Contact action

### Worker image

- Consistent aspect ratio
- Object-fit: cover
- Rounded upper corners
- Appropriate alt text

### Privacy rule

Never expose worker phone numbers in public worker cards or public profile data.

---

## 12\. Worker Verification

### Verified badge

- Background: Green 100
- Text: Green 700
- Icon: Shield check
- Radius: Full

Use the badge only when the worker has actually been verified.

Do not invent verification claims.

### Verification states

- Pending verification
- Verified
- Rejected
- Suspended

Use text labels alongside status colors.

---

## 13\. Pricing and Contact Unlocking

### Price display

Use Ethiopian Birr.

Example:
ETB 50

The price should be:

- Clearly visible
- Close to the unlock action
- Consistent across worker cards and profile pages

### Contact unlock button

Label:
Unlock Contact

The action must:

1. Check authentication.
2. Initiate the appropriate purchase flow.
3. Wait for server-side payment verification.
4. Grant contact access only after successful verification.

### Contact privacy

- Hide the phone number before purchase.
- Do not include private numbers in public API responses.
- Do not store unlocked contact information in public frontend data.
- Allow customers to revisit previously purchased contacts.

---

## 14\. Navigation

### Website navigation

Include:

- Logo
- Home
- Browse Workers
- About
- FAQs
- Contact
- Login
- Sign Up

### Mobile navigation

Use a compact menu.

Keep primary navigation accessible.

### Mobile app bottom navigation

Recommended:

- Home
- Search
- Contacts
- Profile

Use clear icons and text labels.

---

## 15\. Icons

Use Lucide React.

Preferred style:

- Outline icons
- Consistent stroke weight
- Simple and recognizable

Use icons for:

- Search
- Location
- Verification
- Phone
- Lock
- Payment
- Worker categories
- Navigation

Do not mix unrelated icon styles.

Avoid decorative icons that do not improve understanding.

---

## 16\. Imagery

### Photography direction

Use authentic, high-quality professional photography.

Images should represent:

- Workers in their professional environment
- Professional skills and services
- Diverse people
- Warm, natural lighting
- Clean backgrounds

### Image rules

- Use consistent image ratios.
- Avoid stretched images.
- Use object-fit: cover.
- Provide meaningful alt text.
- Avoid misleading or fabricated worker credentials.

Use approved worker photographs for actual worker profiles.

Use clearly marked sample images during development.

---

## 17\. Landing Page Design

### Section order

1. Navigation
2. Hero
3. Popular Categories
4. Featured Professionals
5. How It Works
6. Mobile App Promotion
7. Testimonials
8. Footer

### Hero section

Headline:
Find Trusted Professionals Near You.

Supporting text:
Discover skilled and reliable workers for your home, business, and everyday needs.

Include:

- Profession search
- Location selection
- Search button
- Trust indicators
- Professional photography

### Popular Categories

- Nannies
- Drivers
- Delivery Workers
- Houseworkers
- Chefs
- Tutors
- Other Professionals

### Featured Professionals

Use consistent worker cards.

Do not expose phone numbers.

### How It Works

1. Discover Professionals
2. Unlock Contact
3. Connect Directly

### Mobile App Promotion

Include:

- Google Play download button
- Apple App Store download button
- Mobile app preview
- Benefits of the mobile application

Do not invent published store URLs.

### Testimonials

Use real customer testimonials only when available.

Mark placeholder testimonials as demo content.

### Footer

Include:

- Logo
- Brand description
- Navigation
- Contact information
- Social links
- Privacy Policy
- Terms of Service

---

## 18\. Mobile Application

Use the same design tokens as the website.

### Mobile-specific rules

- Minimum touch target: 44 × 44px
- Screen padding: 16px
- Card radius: 16px
- Search input height: 48px
- Compact typography
- Bottom navigation
- Sticky contact-unlock action where appropriate

### Mobile screens

- Home
- Search and discovery
- Worker profile
- Contact unlock
- Payment
- Unlocked contacts
- Account

Keep the experience simple and focused.

---

## 19\. Admin Dashboard

The admin dashboard should use the same brand identity but prioritize operational efficiency.

### Layout

- Sidebar navigation
- Top navigation
- Main content area
- Dashboard cards
- Tables
- Filters
- Forms

### Admin sections

- Overview
- Workers
- Categories
- Customers
- Transactions
- Settings

### Admin design rules

- Use compact tables.
- Use clear status labels.
- Keep destructive actions visually distinct.
- Confirm important destructive operations.
- Provide useful empty states.
- Support responsive layouts.

---

## 20\. Accessibility

Follow WCAG 2.2 AA where applicable.

Requirements:

- Semantic HTML
- Keyboard navigation
- Visible focus indicators
- Accessible labels
- Appropriate text contrast
- Meaningful image alt text
- Reduced-motion support
- Accessible error messages

Do not use color as the only indicator of status.

---

## 21\. Motion and Animation

Use Framer Motion for subtle animation.

Recommended:

- Section entrance
- Card hover
- Button transitions
- Small decorative movement

Avoid:

- Excessive motion
- Long delays
- Distracting animation
- Animation that blocks interaction

Respect reduced-motion preferences.

---

## 22\. Design Implementation Rules

Before creating new styles:

1. Inspect the existing project.
2. Check existing design tokens.
3. Reuse existing components.
4. Follow AGENTS.md.
5. Follow the digital-workers-ui skill when applicable.

Do not:

- Duplicate design tokens.
- Introduce unnecessary CSS frameworks.
- Add arbitrary colors.
- Invent new typography scales.
- Use inconsistent spacing.
- Create fake functionality.

Keep the design system centralized and maintainable.

---

## 23\. Quality Checklist

Before completing a UI task:

- [ ] Uses approved brand colors
- [ ] Uses Manrope typography
- [ ] Follows spacing and radius tokens
- [ ] Responsive on mobile, tablet, and desktop
- [ ] No horizontal overflow
- [ ] Accessible controls and focus states
- [ ] Worker phone numbers remain private
- [ ] Payment behavior is truthful
- [ ] Components are reusable
- [ ] Existing functionality is preserved
- [ ] Lint and type checks pass when available

---

## 24\. Future Design System Extensions

Potential future additions:

- Amharic language support
- Additional Ethiopian cities
- More worker categories
- Expanded mobile app components
- Additional payment providers
- Dark mode
- Additional accessibility refinements

Do not implement these unless requested.