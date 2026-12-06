// Simple mode 3-question scoring and verdict copy. Run with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTIONS, VERDICT_COPY, countYes, getVerdict } from "./verdict.ts";

test("Simple mode has three plain-English questions", () => {
  assert.equal(QUESTIONS.length, 3);
  for (const q of QUESTIONS) assert.ok(q.length > 20 && q.endsWith("?"));
});

test("countYes counts true answers accurately", () => {
  assert.equal(countYes([]), 0);
  assert.equal(countYes([false, false, false]), 0);
  assert.equal(countYes([false, true, false]), 1);
  assert.equal(countYes([true, false, true]), 2);
  assert.equal(countYes([true, true, true]), 3);
});

test("getVerdict maps yes counts: 0 -> GREEN, 1 -> AMBER, 2+ -> RED", () => {
  assert.equal(getVerdict([]), "GREEN");
  assert.equal(getVerdict([false, false, false]), "GREEN");
  assert.equal(getVerdict([true, false, false]), "AMBER");
  assert.equal(getVerdict([false, true, true]), "RED");
  assert.equal(getVerdict([true, true, true]), "RED");
});

test("every verdict has a label and calm, jargon-free message", () => {
  for (const key of ["RED", "AMBER", "GREEN"] as const) {
    const copy = VERDICT_COPY[key];
    assert.ok(copy.label.length > 0);
    assert.ok(copy.message.length > 20);
    assert.ok(!/\b(score|ai|hmac|algorithm)\b/i.test(copy.message), copy.message);
  }
});
