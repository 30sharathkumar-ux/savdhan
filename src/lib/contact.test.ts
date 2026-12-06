// Trusted contact validation, storage parsing and dial/WhatsApp links. Run with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONTACT_STORAGE_KEY,
  NAME_MAX_LENGTH,
  WHATSAPP_MESSAGE,
  formatPhone,
  normaliseName,
  normalisePhone,
  parseContact,
  telHref,
  validateContact,
  whatsappHref,
} from "./contact.ts";

test("storage key uses Savdhan namespace", () => {
  assert.equal(CONTACT_STORAGE_KEY, "savdhan.trustedContact.v1");
});

test("normalises Indian 10-digit, 0-prefixed, 91-prefixed and +91 mobile numbers", () => {
  for (const raw of ["9876543210", "09876543210", "919876543210", "+91 98765-43210", "+91 (98765) 43210"]) {
    assert.equal(normalisePhone(raw), "+919876543210", raw);
  }
});

test("rejects invalid Indian mobile numbers and accepts valid international numbers", () => {
  assert.equal(normalisePhone("1234567890"), null); // does not start with 6-9
  assert.equal(normalisePhone("+911234567890"), null);
  assert.equal(normalisePhone("98765"), null);
  assert.equal(normalisePhone("abc9876543210"), null);
  assert.equal(normalisePhone("+44 20 7946 0958"), "+442079460958");
  assert.equal(normalisePhone("+12345"), null); // too short
});

test("normalises names and enforces maximum length", () => {
  assert.equal(normaliseName("  Papa   Ji "), "Papa Ji");
  assert.equal(normaliseName("   "), null);
  assert.equal(normaliseName("x".repeat(NAME_MAX_LENGTH)), "x".repeat(NAME_MAX_LENGTH));
  assert.equal(normaliseName("x".repeat(NAME_MAX_LENGTH + 1)), null);
});

test("validateContact returns cleaned contact or plain-English errors", () => {
  assert.deepEqual(validateContact("  Rohan ", "98765 43210"), {
    ok: true,
    contact: { name: "Rohan", phone: "+919876543210" },
  });

  const badBoth = validateContact("", "123");
  assert.equal(badBoth.ok, false);
  if (!badBoth.ok) {
    assert.ok(badBoth.nameError);
    assert.ok(badBoth.phoneError);
  }
});

test("parseContact loads valid JSON and rejects malformed or non-matching data", () => {
  const valid = JSON.stringify({ name: "Mummy", phone: "9876543210" });
  assert.deepEqual(parseContact(valid), { name: "Mummy", phone: "+919876543210" });

  for (const bad of [null, "", "{bad json", "null", "[]", JSON.stringify({ name: "Mummy", phone: "123" })]) {
    assert.equal(parseContact(bad), null, String(bad));
  }
});

test("formats phone numbers and builds tel/WhatsApp links safely", () => {
  assert.equal(formatPhone("+919876543210"), "+91 98765 43210");
  assert.equal(formatPhone("+442079460958"), "+442079460958");
  assert.equal(telHref("+919876543210"), "tel:+919876543210");
  assert.equal(
    whatsappHref("+919876543210"),
    `https://wa.me/919876543210?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`,
  );
  assert.equal(
    whatsappHref("+919876543210", "Call me"),
    "https://wa.me/919876543210?text=Call%20me",
  );
});
