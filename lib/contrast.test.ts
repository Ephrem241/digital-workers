import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrastRatio, meetsAA, parseHex, readCssColorTokens } from "./contrast.ts";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const t = readCssColorTokens(css);
const WHITE = "#ffffff";

test("parses short and long hex", () => {
  assert.deepEqual(parseHex("#fff"), [255, 255, 255]);
  assert.deepEqual(parseHex("#07864B"), [7, 134, 75]);
  assert.throws(() => parseHex("green"));
});

test("contrast ratio matches known WCAG values", () => {
  assert.equal(contrastRatio("#000000", WHITE).toFixed(1), "21.0");
  assert.equal(contrastRatio(WHITE, WHITE), 1);
  assert.equal(contrastRatio("#07864b", WHITE).toFixed(2), "4.65");
});

test("reads the design tokens from globals.css", () => {
  for (const name of ["navy", "green", "green-50", "green-700", "accent", "background", "success-bright", "error-bright"]) {
    assert.ok(t[name], `missing --dw-${name}`);
  }
});

// Every text/background pair the components use must pass AA for normal text.
const textPairs: [fg: string, bg: string][] = [
  [WHITE, "navy"], // navy buttons, brand panel, banner
  [WHITE, "green"], // primary buttons, current page, selected chip
  [WHITE, "green-hover"], // primary hover
  [WHITE, "error"], // destructive
  ["navy", "background"],
  ["navy", "surface"],
  ["navy", "admin-background"], // admin dashboard (spec 0010)
  ["text", "admin-background"],
  ["muted", "admin-background"],
  ["green-700", "admin-background"],
  ["navy", "green-50"], // alerts, category tiles
  ["navy", "info-50"],
  ["navy", "warning-50"],
  ["navy", "error-50"],
  ["navy", "surface-muted"], // chips, feature card
  ["text", "background"],
  ["text", "surface"],
  ["muted", "background"],
  ["muted", "surface"],
  ["text", "green-50"], // alert body (muted fails on tints: 4.3:1)
  ["text", "info-50"],
  ["text", "warning-50"],
  ["text", "error-50"],
  ["green", "surface"], // links and outline buttons on white
  ["green-700", "green-50"], // secondary button, badges on tints
  ["green-700", "surface"],
  ["error", "surface"], // field errors
];

for (const [fg, bg] of textPairs) {
  const fgHex = fg === WHITE ? WHITE : t[fg];
  test(`${fg} on ${bg} passes AA for text`, () => {
    const ratio = contrastRatio(fgHex, t[bg]);
    assert.ok(meetsAA(fgHex, t[bg]), `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
  });
}

// Known failures: these must stay icon/fill-only. If a token change makes them
// pass, update the rules; if it makes a pass above fail, fix the token.
test("bright and accent colours are not safe behind white text", () => {
  for (const bg of ["accent", "warning", "success-bright", "error-bright", "green-bright"]) {
    assert.ok(!meetsAA(WHITE, t[bg]), `white on ${bg} unexpectedly passes`);
  }
});

test("green as small text on tints fails, which is why green-700 exists", () => {
  assert.ok(!meetsAA(t.green, t["green-50"]));
});
