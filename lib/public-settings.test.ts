import { test } from "node:test";
import assert from "node:assert/strict";
import { backupsUrl } from "./build-info.ts";
import { DEFAULT_PUBLIC_SETTINGS, publicSettingsFromRow, wordmark } from "./public-settings.ts";

const row = {
  name: "Helpers", description: "Text", support_email: null, support_phone: null,
  logo_key: `brand/${"a".repeat(32)}.webp`, logo_dark_key: "workers/x.webp", favicon_key: null,
  maintenance_on: false, maintenance_message: null,
};

test("public settings: falls back, and refuses a key that is not a brand image", () => {
  assert.equal(publicSettingsFromRow(null), DEFAULT_PUBLIC_SETTINGS);
  const s = publicSettingsFromRow(row);
  assert.equal(s.name, "Helpers");
  assert.equal(s.logoKey, row.logo_key);
  assert.equal(s.logoDarkKey, null);
  assert.equal(s.maintenanceMessage, "");
  assert.equal(publicSettingsFromRow({ ...row, name: " " }).name, DEFAULT_PUBLIC_SETTINGS.name);
});

test("wordmark splits after the first word", () => {
  assert.deepEqual(wordmark("Digital Workers"), ["Digital", "Workers"]);
  assert.deepEqual(wordmark(" One "), ["One", ""]);
  assert.deepEqual(wordmark("A B C"), ["A", "B C"]);
});

test("backupsUrl: only for a Supabase address", () => {
  const ref = "a".repeat(20);
  assert.equal(backupsUrl(`https://${ref}.supabase.co`), `https://supabase.com/dashboard/project/${ref}/database/backups/scheduled`);
  for (const v of [undefined, "http://127.0.0.1:54321", `https://${ref}.supabase.co.evil.test`]) assert.equal(backupsUrl(v), null);
});
