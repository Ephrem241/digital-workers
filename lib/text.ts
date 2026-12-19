/** Small text helpers shared by the admin form and list logic. Pure. */

/** Collapse whitespace and trim. Anything but a string becomes "". */
export function cleanText(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

/** "addis-ababa": lowercase letters, numbers and single hyphens. */
export function isSlug(value: string, maxLength = 60): boolean {
  return value.length <= maxLength && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}
