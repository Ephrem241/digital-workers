/**
 * WCAG 2.x contrast helpers. Pure functions, no imports, so they can be unit
 * tested and reused by scripts. Used by lib/contrast.test.ts to keep the
 * colour tokens in app/globals.css AA-safe.
 */

/** Parses "#rgb" or "#rrggbb" into 0–255 channels. */
export function parseHex(hex: string): [number, number, number] {
  const h = hex.trim().replace(/^#/, "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`Not a hex colour: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

/** Relative luminance (WCAG 2.x definition). */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two colours, from 1 to 21. Order does not matter. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** AA thresholds: 4.5 for normal text, 3 for large text, icons and borders. */
export function meetsAA(fg: string, bg: string, kind: "text" | "large" = "text"): boolean {
  return contrastRatio(fg, bg) >= (kind === "text" ? 4.5 : 3);
}

/** Reads `--dw-name: #hex;` declarations from a CSS string. */
export function readCssColorTokens(css: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const m of css.matchAll(/--dw-([a-z0-9-]+):\s*(#[0-9a-f]{3,6})\s*;/gi)) {
    tokens[m[1]] = m[2];
  }
  return tokens;
}
