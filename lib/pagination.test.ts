import { test } from "node:test";
import assert from "node:assert/strict";
import { pageWindow } from "./pagination.ts";

test("pageWindow: short lists show every page", () => {
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(3, 7), [1, 2, 3, 4, 5, 6, 7]);
});

test("pageWindow: long lists show both ends and the current page", () => {
  assert.deepEqual(pageWindow(1, 63), [1, 2, 3, 4, "gap", 63]);
  assert.deepEqual(pageWindow(30, 63), [1, "gap", 29, 30, 31, "gap", 63]);
  assert.deepEqual(pageWindow(63, 63), [1, "gap", 60, 61, 62, 63]);
});

test("pageWindow: numbers only go up, the current page is there, no gap hides one page", () => {
  for (let total = 1; total <= 30; total++) {
    for (let current = 1; current <= total; current++) {
      const pages = pageWindow(current, total);
      assert.ok(pages.includes(current) && pages[0] === 1 && pages.at(-1) === total);
      pages.forEach((p, i) => {
        if (i === 0) return;
        const prev = pages[i - 1];
        if (p === "gap") assert.ok((pages[i + 1] as number) - (prev as number) > 2, `${current}/${total}`);
        else if (prev !== "gap") assert.equal(p, prev + 1, `${current}/${total}`);
      });
    }
  }
});
