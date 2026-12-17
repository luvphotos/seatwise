import { test } from "node:test";
import assert from "node:assert/strict";
import { preferredLabels, periodFor } from "../web/priorities.mjs";
const show = {
  date: "2026-12-19",
  time: "13:30",
  address: "312 W. 34th St., New York, NY 10001",
  name: "AMC 34th Street",
};
const prefs = {
  days: ["Sat", "Sun"],
  times: ["Afternoon"],
  place: "Manhattan",
};
test("weekday and time use the theater's local listing, including Manhattan aliases", () => {
  assert.deepEqual(preferredLabels(show, prefs), [
    "Sat",
    "Afternoon",
    "Manhattan",
  ]);
  assert.deepEqual(
    preferredLabels(
      { ...show, address: "1 Main St., Brooklyn, NY 11201", time: "17:00" },
      prefs,
    ),
    ["Sat"],
  );
  assert.deepEqual(
    preferredLabels(
      {
        ...show,
        date: "2026-12-18",
        time: "22:00",
        address: "1 Main St., Brooklyn, NY 11201",
      },
      prefs,
    ),
    [],
  );
});
test("midnight stays in the late-night window", () => {
  assert.deepEqual(
    ["00:00", "05:00", "12:00", "17:00", "22:00"].map(periodFor),
    ["Late night", "Morning", "Afternoon", "Evening", "Late night"],
  );
});
