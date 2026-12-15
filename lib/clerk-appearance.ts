/**
 * Clerk's sign in, sign up and account screens, themed with our design
 * tokens (CSS variables from app/globals.css), never raw colour values.
 */
export const CLERK_APPEARANCE = {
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
