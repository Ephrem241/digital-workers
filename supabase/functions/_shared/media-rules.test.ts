import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allowedOrigin,
  chunk,
  isPhotoKey,
  isPublicKey,
  MAX_IMAGE_BYTES,
  MAX_VIEW_IDS,
  MAX_UPLOAD_BYTES,
  newPhotoKey,
  newUploadKey,
  purgeUrls,
  readUploadRequest,
  readViewRequest,
  safeEqual,
} from "./media-rules.ts";
import { isBrandKey, isCategoryIconKey, mediaPurgeUrls } from "../../../lib/media.ts";

const WORKER = "3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c";

test("upload requests: only uuids, allowed types and sizes up to 5 MB", () => {
  assert.deepEqual(readUploadRequest({ workerId: WORKER.toUpperCase(), contentType: "image/webp", size: 1000 }), {
    ok: true,
    value: { purpose: "worker-photo", workerId: WORKER, contentType: "image/webp", size: 1000 },
  });
  assert.equal(readUploadRequest(null).ok, false);
  assert.deepEqual(readUploadRequest({ workerId: "x", contentType: "image/webp", size: 1 }), { ok: false, status: 400, error: "bad_worker" });
  assert.deepEqual(readUploadRequest({ workerId: WORKER, contentType: "image/gif", size: 1 }), { ok: false, status: 422, error: "bad_type" });
  assert.deepEqual(readUploadRequest({ workerId: WORKER, contentType: "image/png", size: MAX_UPLOAD_BYTES + 1 }), { ok: false, status: 422, error: "bad_size" });
  assert.deepEqual(readUploadRequest({ workerId: WORKER, contentType: "image/png", size: 1.5 }), { ok: false, status: 422, error: "bad_size" });
});

test("new keys follow the database rule", () => {
  const key = newPhotoKey(WORKER, "image/jpeg", "0E1D2C3B-4A59-4687-9586-A4B3C2D1E0F9");
  assert.equal(key, `workers/${WORKER}/0e1d2c3b4a5946879586a4b3c2d1e0f9.jpg`);
  assert.equal(isPhotoKey(key), true);
  assert.throws(() => newPhotoKey(WORKER, "image/gif", "0e1d2c3b-4a59-4687-9586-a4b3c2d1e0f9"));
  assert.throws(() => newPhotoKey("../x", "image/png", "0e1d2c3b-4a59-4687-9586-a4b3c2d1e0f9"));
});

test("brand images and category icons: their own checks, limit and keys", () => {
  const UID = "0e1d2c3b-4a59-4687-9586-a4b3c2d1e0f9";
  assert.deepEqual(readUploadRequest({ purpose: "brand", contentType: "image/png", size: 10 }), {
    ok: true,
    value: { purpose: "brand", contentType: "image/png", size: 10 },
  });
  assert.equal(readUploadRequest({ purpose: "brand", contentType: "image/png", size: MAX_IMAGE_BYTES + 1 }).ok, false);
  // SVG can hold scripts.
  assert.equal(readUploadRequest({ purpose: "brand", contentType: "image/svg+xml", size: 10 }).ok, false);
  assert.deepEqual(readUploadRequest({ purpose: "category-icon", contentType: "image/png", size: 10 }), {
    ok: false, status: 400, error: "bad_category",
  });
  assert.deepEqual(readUploadRequest({ purpose: "backup", workerId: WORKER, contentType: "image/png", size: 10 }), {
    ok: false, status: 400, error: "bad_purpose",
  });

  const brand = newUploadKey({ purpose: "brand" }, "image/png", UID);
  assert.equal(brand, "brand/0e1d2c3b4a5946879586a4b3c2d1e0f9.png");
  assert.equal(isBrandKey(brand), true);
  const icon = newUploadKey({ purpose: "category-icon", categoryId: WORKER }, "image/webp", UID);
  assert.equal(icon, `categories/${WORKER}/0e1d2c3b4a5946879586a4b3c2d1e0f9.webp`);
  assert.equal(isCategoryIconKey(WORKER, icon), true);
  assert.equal(isCategoryIconKey(UID, icon), false);
  for (const key of [brand, icon, newPhotoKey(WORKER, "image/webp", UID)]) assert.equal(isPublicKey(key), true);
  // Only photos may be copied from or deleted in the private bucket.
  assert.equal(isPhotoKey(brand), false);
  assert.equal(isPublicKey("brand/../workers/x.png"), false);
  assert.throws(() => newUploadKey({ purpose: "category-icon", categoryId: "../x" }, "image/png", UID));
});

test("purge URLs match the website loader exactly", () => {
  const key = `workers/${WORKER}/0123456789abcdef0123456789abcdef.webp`;
  const base = "https://media.example.com/";
  assert.deepEqual(purgeUrls(key, base), mediaPurgeUrls(key, base));
  assert.equal(purgeUrls(key, base).length, 7);
  assert.deepEqual(purgeUrls(key, ""), []);
});

test("CORS origins, batching and secret comparison", () => {
  assert.equal(allowedOrigin("https://a.example", "https://a.example/, http://localhost:3000"), "https://a.example");
  assert.equal(allowedOrigin("https://evil.example", "https://a.example"), null);
  assert.equal(allowedOrigin(null, "https://a.example"), null);
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("", ""), false);
});

test("view requests: 1 to 100 uuids, no duplicates", () => {
  assert.deepEqual(readViewRequest({ photoIds: [WORKER, WORKER.toUpperCase()] }), [WORKER]);
  assert.equal(readViewRequest(null), null);
  assert.equal(readViewRequest({}), null);
  assert.equal(readViewRequest({ photoIds: [] }), null);
  assert.equal(readViewRequest({ photoIds: [WORKER, "../secret"] }), null);
  assert.equal(readViewRequest({ photoIds: [WORKER, 5] }), null);
  assert.equal(readViewRequest({ photoIds: Array(MAX_VIEW_IDS + 1).fill(WORKER) }), null);
});
