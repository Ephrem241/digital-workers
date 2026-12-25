/**
 * CSV files that are safe to open in a spreadsheet. No imports, so this file
 * can be unit-tested directly.
 */

/**
 * One cell. Spreadsheets run text that starts with one of these characters as
 * a formula, and names are typed by strangers, so such text gets a leading
 * apostrophe and stays text. A real number cannot be a formula, so it is
 * written as it is.
 */
function cell(value: string | number): string {
  if (typeof value === "number") return String(value);
  const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** A header and rows as CSV. The mark at the start tells Excel it is UTF-8, so Amharic names stay readable. */
export function toCsv(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  return `\uFEFF${[header, ...rows].map((row) => `${row.map(cell).join(",")}\r\n`).join("")}`;
}
