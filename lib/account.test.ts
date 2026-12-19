import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contactFromRow,
  formatAccountDate,
  pageFromParam,
  pageOffset,
  greetingName,
  purchaseDetailFromRow,
  purchaseFromRow,
  savedWorkerFromRow,
  shortName,
  summaryFromRow,
  toPage,
  type ContactListRow,
  type PurchaseListRow,
} from "./account.ts";

const contactRow: ContactListRow = {
  worker_id: "3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c",
  display_name: "Abebe K.",
  profession: "Driver",
  location: "Adama",
  is_listed: true,
  unlocked_at: "2026-12-01T09:00:00Z",
  phone_e164: "+251911234567",
  photo_key: "workers/3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c/0123456789abcdef0123456789abcdef.webp",
  verification_status: "verified",
  total_count: "3",
};

const purchaseRow: PurchaseListRow = {
  payment_id: "6a1e2f3c-1111-4c7e-8b1a-2d3e4f5a6b7c",
  created_at: "2026-12-01T09:00:00Z",
  amount_santim: 5000,
  currency: "ETB",
  status: "succeeded",
  provider_reference: "ref-1",
  worker_id: contactRow.worker_id,
  display_name: "Abebe K.",
  profession: "Driver",
  is_listed: false,
  photo_key: null,
  verification_status: "pending",
  total_count: 1,
};

test("pageFromParam: whole numbers from 1, everything else is page 1", () => {
  assert.equal(pageFromParam("3"), 3);
  assert.equal(pageFromParam(["2", "9"]), 2);
  assert.equal(pageFromParam(undefined), 1);
  assert.equal(pageFromParam("0"), 1);
  assert.equal(pageFromParam("-2"), 1);
  assert.equal(pageFromParam("1.5"), 1);
  assert.equal(pageFromParam("abc"), 1);
  assert.equal(pageFromParam("99999"), 1);
  assert.equal(pageFromParam("9999"), 5000);
});

test("pageOffset", () => {
  assert.equal(pageOffset(1), 0);
  assert.equal(pageOffset(3, 20), 40);
  assert.equal(pageOffset(0, 20), 0);
});

test("toPage reads the repeated total and counts pages", () => {
  const page = toPage([contactRow, contactRow], 1, contactFromRow, 2);
  assert.equal(page.total, 3);
  assert.equal(page.totalPages, 2);
  assert.equal(page.items.length, 2);

  const empty = toPage<ContactListRow, unknown>([], 4, contactFromRow);
  assert.deepEqual(empty, { items: [], total: 0, page: 4, totalPages: 1 });
  assert.equal(toPage<ContactListRow, unknown>(null, 1, contactFromRow).total, 0);
});

test("contactFromRow keeps valid numbers and treats malformed ones as missing", () => {
  assert.equal(contactFromRow(contactRow).phoneE164, "+251911234567");
  assert.equal(contactFromRow({ ...contactRow, phone_e164: null }).phoneE164, null);
  assert.equal(contactFromRow({ ...contactRow, phone_e164: "0911 234567" }).phoneE164, null);
  assert.equal(contactFromRow({ ...contactRow, is_listed: false }).isListed, false);
});

test("purchaseFromRow maps payments and drops unknown statuses or amounts", () => {
  const p = purchaseFromRow(purchaseRow);
  assert.equal(p?.status, "succeeded");
  assert.equal(p?.amountSantim, 5000);
  assert.deepEqual(p?.worker, {
    id: contactRow.worker_id,
    displayName: "Abebe K.",
    profession: "Driver",
    isListed: false,
    photo: null,
    verified: false,
  });
  assert.equal(purchaseFromRow({ ...purchaseRow, status: "paid" }), null);
  assert.equal(purchaseFromRow({ ...purchaseRow, amount_santim: 0 }), null);
  assert.equal(purchaseFromRow({ ...purchaseRow, amount_santim: 1.5 }), null);
});

test("purchaseFromRow: a deleted worker leaves the payment without a worker", () => {
  const p = purchaseFromRow({ ...purchaseRow, worker_id: null, display_name: null, profession: null, is_listed: null });
  assert.equal(p?.worker, null);
});

test("formatAccountDate uses Ethiopian time", () => {
  // 22:30 UTC is 01:30 the next day in Addis Ababa (UTC+3).
  assert.equal(formatAccountDate("2026-12-04T22:30:00Z"), "5 December 2026");
  assert.equal(formatAccountDate("not a date"), "");
});

test("contactFromRow: photo and verified come through for a listed worker", () => {
  const c = contactFromRow(contactRow);
  assert.equal(c.photo, contactRow.photo_key);
  assert.equal(c.verified, true);
});

test("contactFromRow: a hidden worker shows no photo, a bad key is dropped", () => {
  assert.equal(contactFromRow({ ...contactRow, is_listed: false }).photo, null);
  assert.equal(contactFromRow({ ...contactRow, photo_key: "workers/other/x.webp" }).photo, null);
  assert.equal(contactFromRow({ ...contactRow, verification_status: "pending" }).verified, false);
});

test("purchaseDetailFromRow: adds currency and access, drops bad rows", () => {
  const base = { ...purchaseRow } as Partial<PurchaseListRow>;
  delete base.total_count;
  const d = purchaseDetailFromRow({ ...(base as PurchaseListRow), has_contact: true, needs_review: false, location: "Adama" });
  assert.equal(d?.hasContact, true);
  assert.equal(d?.currency, "ETB");
  assert.equal(d?.needsReview, false);
  assert.equal(d?.location, "Adama");
  assert.equal(purchaseDetailFromRow({ ...(base as PurchaseListRow), status: "weird", has_contact: true, needs_review: false, location: null }), null);
});

test("savedWorkerFromRow: public fields only, verified flag", () => {
  const w = savedWorkerFromRow({
    worker_id: contactRow.worker_id,
    display_name: "Hana T.",
    profession: "Tutor",
    specialization: null,
    location: "Addis Ababa",
    photo_key: null,
    verification_status: "verified",
    unlock_price_santim: 5000,
    years_experience: 4,
    skills: ["Maths"],
    languages: null,
    availability: "part-time",
    has_contact: false,
    saved_at: "2026-12-10T08:00:00Z",
    total_count: 1,
  });
  assert.equal(w.displayName, "Hana T.");
  assert.equal(w.verified, true);
  assert.equal(w.photo, null);
  assert.equal(w.yearsExperience, 4);
  assert.deepEqual(w.skills, ["Maths"]);
  assert.deepEqual(w.languages, []);
  assert.equal(w.availability, "part-time");
  assert.equal(w.hasContact, false);
  assert.equal("phoneE164" in w, false);
});

test("summaryFromRow: bigint strings, nulls and junk", () => {
  assert.deepEqual(
    summaryFromRow({ contacts_count: "3", saved_count: 5, succeeded_payments_count: "2", total_spent_santim: "10000" }),
    { contacts: 3, saved: 5, purchases: 2, spentSantim: 10000 },
  );
  assert.deepEqual(summaryFromRow(null), { contacts: 0, saved: 0, purchases: 0, spentSantim: 0 });
  assert.deepEqual(
    summaryFromRow({ contacts_count: -1, saved_count: "x", succeeded_payments_count: null, total_spent_santim: 1.5 }),
    { contacts: 0, saved: 0, purchases: 0, spentSantim: 0 },
  );
});

test("greetingName and shortName", () => {
  assert.equal(greetingName("Daniel Mekonnen"), "Daniel");
  assert.equal(greetingName("   "), "");
  assert.equal(shortName("Daniel Mekonnen"), "Daniel M.");
  assert.equal(shortName("daniel tesfaye mekonnen"), "daniel M.");
  assert.equal(shortName("Selam"), "Selam");
  assert.equal(shortName(""), "");
});
