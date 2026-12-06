// WAI-ARIA tab keyboard navigation tests. Run with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { handleTabKeyDown, nextTabIndex } from "./tabs.ts";

test("nextTabIndex cycles on ArrowRight/ArrowLeft and jumps on Home/End", () => {
  assert.equal(nextTabIndex("ArrowRight", 0, 3), 1);
  assert.equal(nextTabIndex("ArrowRight", 2, 3), 0);
  assert.equal(nextTabIndex("ArrowLeft", 0, 3), 2);
  assert.equal(nextTabIndex("ArrowLeft", 2, 3), 1);
  assert.equal(nextTabIndex("Home", 2, 3), 0);
  assert.equal(nextTabIndex("End", 0, 3), 2);
  assert.equal(nextTabIndex("Enter", 0, 3), null);
  assert.equal(nextTabIndex("ArrowRight", 0, 0), null);
});

test("handleTabKeyDown prevents default, selects next tab, and moves focus", () => {
  const tabs = ["listen", "message"] as const;
  let selected: string | null = null;
  let prevented = false;
  let focusedIndex: number | null = null;

  const mockElements = [
    { focus: () => { focusedIndex = 0; } },
    { focus: () => { focusedIndex = 1; } },
  ];

  handleTabKeyDown(
    {
      key: "ArrowRight",
      preventDefault: () => { prevented = true; },
      currentTarget: {
        parentElement: {
          querySelectorAll: () => mockElements,
        },
      },
    },
    tabs,
    "listen",
    (id) => { selected = id; },
  );

  assert.equal(prevented, true);
  assert.equal(selected, "message");
  assert.equal(focusedIndex, 1);
});
