import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkPhotoSource,
  fitWithin,
  isWorkerPhotoKey,
  MEDIA_UPLOAD,
  MEDIA_WIDTHS,
  mediaLoaderUrl,
  mediaPurgeUrls,
  mediaUrl,
} from "./media.ts";

const WORKER = "3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c";
const KEY = `workers/${WORKER}/0123456789abcdef0123456789abcdef.webp`;
const BASE = "https://media.example.com";

test("photo keys must belong to the worker and match the database rule", () => {
  assert.equal(isWorkerPhotoKey(WORKER, KEY), true);
  assert.equal(isWorkerPhotoKey(WORKER.toUpperCase(), KEY), true);
  assert.equal(isWorkerPhotoKey("00000000-0000-0000-0000-000000000000", KEY), false);
  assert.equal(isWorkerPhotoKey(WORKER, KEY.replace(".webp", ".gif")), false);
  assert.equal(isWorkerPhotoKey(WORKER, `../${KEY}`), false);
  assert.equal(isWorkerPhotoKey(WORKER, `${KEY}?x=1`), false);
  assert.equal(isWorkerPhotoKey(WORKER, null), false);
});

test("mediaUrl builds the original URL, or null when not configured", () => {
  assert.equal(mediaUrl(KEY, { baseUrl: `${BASE}/`, resize: "on" }), `${BASE}/${KEY}`);
  assert.equal(mediaUrl(KEY, { baseUrl: undefined, resize: "on" }), null);
  assert.equal(mediaUrl(KEY, { baseUrl: "javascript:alert(1)", resize: "on" }), null);
  assert.equal(mediaUrl(null, { baseUrl: BASE, resize: "on" }), null);
});

test("loader: resizing on uses the Cloudflare resizing URL", () => {
  assert.equal(
    mediaLoaderUrl({ src: KEY, width: 640 }, { baseUrl: BASE, resize: "on" }),
    `${BASE}/cdn-cgi/image/width=640,quality=75,format=auto,fit=scale-down,onerror=redirect/${KEY}`,
  );
  assert.match(mediaLoaderUrl({ src: KEY, width: 96, quality: 60 }, { baseUrl: BASE, resize: "on" }), /width=96,quality=60,/);
});

test("loader: resizing off serves the original; local paths pass through", () => {
  assert.equal(mediaLoaderUrl({ src: KEY, width: 640 }, { baseUrl: BASE, resize: "off" }), `${BASE}/${KEY}`);
  assert.equal(mediaLoaderUrl({ src: "/images/demo/a.jpg", width: 640 }, { baseUrl: BASE, resize: "on" }), "/images/demo/a.jpg?w=640");
  assert.equal(mediaLoaderUrl({ src: KEY, width: 640 }, { baseUrl: undefined, resize: "on" }), KEY);
});

test("purge list is the original plus every fixed width", () => {
  const urls = mediaPurgeUrls(KEY, BASE);
  assert.equal(urls.length, 1 + MEDIA_WIDTHS.length);
  assert.equal(urls[0], `${BASE}/${KEY}`);
  for (const w of MEDIA_WIDTHS) assert.ok(urls.some((u) => u.includes(`width=${w},quality=75,`)));
  assert.deepEqual(mediaPurgeUrls(KEY, ""), []);
});

test("checkPhotoSource and fitWithin", () => {
  assert.deepEqual(checkPhotoSource(null), { ok: false, error: "required" });
  assert.deepEqual(checkPhotoSource({ type: "image/gif", size: 10 }), { ok: false, error: "photoType" });
  assert.deepEqual(checkPhotoSource({ type: "image/jpeg", size: MEDIA_UPLOAD.maxSourceBytes + 1 }), { ok: false, error: "photoSize" });
  assert.deepEqual(checkPhotoSource({ type: "image/png", size: 1000 }), { ok: true });
  assert.deepEqual(fitWithin(4000, 3000), { width: 1200, height: 900 });
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 });
});
