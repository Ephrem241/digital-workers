import { test } from "node:test";
import assert from "node:assert/strict";
import { isBot } from "./profile-views.ts";

test("programs are not visitors", () => {
  for (const ua of [null, "", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "WhatsApp/2.23", "curl/8.1", "Mozilla/5.0 HeadlessChrome/120"]) {
    assert.equal(isBot(ua), true, String(ua));
  }
});

test("browsers are visitors", () => {
  for (const ua of [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Linux; Android 9; CUBOT X19) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  ]) {
    assert.equal(isBot(ua), false, ua);
  }
});
