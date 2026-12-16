/**
 * Clerk's sign in, sign up and account screens, themed with our design
 * tokens (CSS variables from app/globals.css), never raw colour values.
 */
export const CLERK_APPEARANCE = {
  // Clerk's CSS goes in this layer, declared below `utilities` in
  // app/globals.css, so classes passed in `elements` win over Clerk's own.
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "var(--color-green)",
    colorPrimaryForeground: "var(--color-white)",
    colorForeground: "var(--color-text)",
    colorMutedForeground: "var(--color-muted)",
    colorBackground: "var(--color-surface)",
    colorInput: "var(--color-surface)",
    colorInputForeground: "var(--color-text)",
    colorBorder: "var(--color-border)",
    colorDanger: "var(--color-error)",
    colorSuccess: "var(--color-success)",
    colorWarning: "var(--color-warning)",
    colorRing: "var(--color-green)",
    fontFamily: "var(--font-sans)",
    borderRadius: "var(--radius-control)",
  },
} as const;

/**
 * For Clerk screens placed inside our own card (AuthShell): our heading and
 * card frame stay, Clerk's card box and header are removed.
 */
export const CLERK_EMBEDDED = {
  elements: {
    rootBox: "w-full",
    cardBox: "w-full max-w-none rounded-none border-0 shadow-none",
    card: "w-full rounded-none border-0 bg-transparent p-0 shadow-none",
    header: "hidden",
    footer: "bg-none bg-transparent",
  },
} as const;

/**
 * Clerk's sign in and sign up inside the tabbed auth card (spec 0006): our
 * heading, tabs and "Create Account" line replace Clerk's header and
 * footer; pill inputs with icons (drawn by `.dw-clerk` rules in
 * globals.css), a green pill button, then "or continue with" and the social
 * buttons Clerk has switched on (Google), as in the design.
 */
export const CLERK_AUTH_CARD = {
  options: {
    socialButtonsPlacement: "bottom",
    socialButtonsVariant: "blockButton",
  },
  elements: {
    ...CLERK_EMBEDDED.elements,
    rootBox: "dw-clerk w-full",
    footer: "hidden",
    main: "gap-6",
    form: "gap-5",
    formFieldRow: "gap-4",
    // The label stays for screen readers; the placeholder and icon show it.
    formField: "flex flex-col",
    formFieldLabelRow: "order-last m-0 min-h-0 justify-end",
    formFieldLabel: "sr-only",
    formFieldAction: "mt-3 text-small font-semibold text-green underline underline-offset-4 hover:text-green-hover",
    formFieldInput:
      "h-14 max-h-none rounded-full border border-border bg-surface ps-14 pe-5 text-body text-text shadow-none " +
      "placeholder:text-muted hover:border-subtle focus:border-green focus:shadow-focus",
    formFieldInputShowPasswordButton: "me-2 size-11 rounded-full text-muted hover:bg-surface-muted hover:text-navy",
    formFieldErrorText: "text-small text-error",
    formButtonPrimary:
      "h-14 rounded-full bg-green text-h4 font-semibold normal-case text-white shadow-glow-green " +
      "hover:bg-green-hover hover:shadow-glow-green-strong focus-visible:shadow-focus after:hidden",
    dividerRow: "my-1",
    dividerLine: "bg-border",
    dividerText: "px-4 text-body text-text",
    socialButtons: "gap-4",
    socialButtonsBlockButton:
      "h-14 rounded-full border border-border bg-surface shadow-sm hover:bg-surface-muted",
    socialButtonsBlockButtonText: "text-small font-semibold text-navy",
    otpCodeFieldInput: "rounded-control border-border",
    identityPreview: "rounded-full border-border",
    alternativeMethodsBlockButton: "h-12 rounded-full border-border",
    alert: "rounded-control",
  },
} as const;
