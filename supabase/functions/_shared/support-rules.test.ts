import assert from "node:assert/strict";
import { test } from "node:test";
import { isPhotoKey, isPublicKey } from "./media-rules.ts";
import { isSupportKey, isWhatItClaims, MAX_SUPPORT_BYTES, readSupportRequest, START_BYTES, storedHeaders } from "./support-rules.ts";

const id = "0a1b2c3d-0000-4000-8000-0123456789ab";
const start = { step: "start", name: "receipt.pdf", contentType: "application/pdf", size: 1000 };
const bytes = (text: string) => new TextEncoder().encode(text.padEnd(START_BYTES)).slice(0, START_BYTES);

test("start: only images and PDF, up to 5 MB", () => {
  assert.ok(readSupportRequest(start).ok);
  assert.ok(readSupportRequest({ ...start, size: MAX_SUPPORT_BYTES }).ok);
  for (const contentType of ["image/svg+xml", "text/html", "application/x-msdownload", "", "toString", null]) {
    assert.deepEqual(readSupportRequest({ ...start, contentType }), { ok: false, status: 422, error: "bad_type" });
  }
  for (const size of [0, -1, 1.5, MAX_SUPPORT_BYTES + 1, "10", NaN]) {
    assert.deepEqual(readSupportRequest({ ...start, size }), { ok: false, status: 422, error: "bad_size" });
  }
});

test("check and open: only ids", () => {
  assert.deepEqual(readSupportRequest({ step: "check", id: id.toUpperCase() }), { ok: true, value: { step: "check", id } });
  assert.deepEqual(readSupportRequest({ step: "open", ids: [id, id] }), { ok: true, value: { step: "open", ids: [id] } });
  for (const body of [null, {}, { step: "check", id: "../x" }, { step: "open", ids: [] }, { step: "open", ids: ["x"] }, { step: "open", ids: Array(51).fill(id) }]) {
    assert.equal(readSupportRequest(body).ok, false);
  }
});

test("a file must be what it claims", () => {
  assert.ok(isWhatItClaims(bytes("%PDF-1.7"), "application/pdf"));
  assert.ok(isWhatItClaims(bytes("RIFF\0\0\0\0WEBP"), "image/webp"));
  assert.ok(isWhatItClaims(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"));
  assert.ok(isWhatItClaims(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png"));
  const exe = bytes("MZ\x90\0");
  const svg = bytes("<svg xmlns=");
  const html = bytes("<!DOCTYPE html>");
  for (const type of ["application/pdf", "image/webp", "image/jpeg", "image/png", "text/html"]) {
    for (const file of [exe, svg, html, new Uint8Array()]) assert.equal(isWhatItClaims(file, type), false);
  }
  assert.equal(isWhatItClaims(bytes("%PDF-1.7"), "image/png"), false);
});

test("support keys are never photo or public keys", () => {
  const name = "0123456789abcdef0123456789abcdef";
  for (const key of [`support/${id}/${name}.pdf`, `support-uploads/${id}/${name}.webp`]) {
    assert.ok(isSupportKey(key));
    assert.equal(isPhotoKey(key), false);
    assert.equal(isPublicKey(key), false);
  }
  for (const key of [`workers/${id}/${name}.webp`, `support/${id}/../${name}.pdf`, `support/${id}/${name}.exe`, null]) {
    assert.equal(isSupportKey(key), false);
  }
});

test("a PDF is always a download, and a name cannot add a header", () => {
  const h = storedHeaders("application/pdf", "ደረሰኝ (1)'\r\nX: y.pdf");
  assert.match(h["Content-Disposition"], /^attachment; filename\*=UTF-8''[A-Za-z0-9%._~-]+$/);
  assert.match(storedHeaders("image/webp", "a.webp")["Content-Disposition"], /^inline;/);
});
