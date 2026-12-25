import { test } from "node:test";
import assert from "node:assert/strict";
import { toCsv } from "./csv.ts";

const line = (...cells: (string | number)[]) => toCsv(["h"], [cells]).split("\r\n").slice(1).join("\r\n");

test("header, rows and the UTF-8 mark", () => {
  assert.equal(toCsv(["Name", "Amount"], [["ሰላም", "50.00"]]), "\uFEFFName,Amount\r\nሰላም,50.00\r\n");
  assert.equal(toCsv(["Name"], []), "\uFEFFName\r\n");
});

test("commas, quotes and line breaks are quoted", () => {
  assert.equal(line('a,b', 'say "hi"', "two\nlines"), '"a,b","say ""hi""","two\nlines"\r\n');
});

test("text that a spreadsheet would run as a formula stays text", () => {
  for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)", " =1", "\t=1"]) assert.ok(line(bad).startsWith(`'${bad}`), bad);
  assert.equal(line("\rx"), `"'\rx"\r\n`);
  assert.equal(line('=HYPERLINK("http://x","y")'), `"'=HYPERLINK(""http://x"",""y"")"\r\n`);
  assert.equal(line("DW-1", "a=b", "2026-12-01"), "DW-1,a=b,2026-12-01\r\n");
});

test("a real number stays a number, also below zero", () => {
  assert.equal(line(-20, "-20", 1.5), "-20,'-20,1.5\r\n");
});
