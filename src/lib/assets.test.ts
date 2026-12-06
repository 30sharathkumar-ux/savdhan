// Approved static artwork paths and existence checks. Run with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { FAMILY_IMAGE, HERO_IMAGE, hasFamilyImage, hasHeroImage } from "./assets.ts";

test("asset paths use Savdhan artwork filenames", () => {
  assert.equal(HERO_IMAGE, "/assets/savdhan.jpeg");
  assert.equal(FAMILY_IMAGE, "/assets/family-hands.jpeg");
});

test("approved artwork files exist in public/assets", () => {
  assert.equal(hasHeroImage(), true);
  assert.equal(hasFamilyImage(), true);
});
