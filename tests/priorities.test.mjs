import test from "node:test";
import assert from "node:assert/strict";
import { preferredLabels, inWindow } from "../web/priorities.mjs";
const show = {
  date: "2026-12-19",
  time: "13:30",
  formats: ["Infinity Vision", "RPX"],
};
const prefs = {
  date: "2026-12-19",
  start: "12:15",
  end: "14:45",
  formats: ["RPX", "Infinity Vision"],
};
test("an exact date, custom window and overlapping formats count once each", () => {
  assert.deepEqual(preferredLabels(show, prefs), [
    "Dec 19",
    "Preferred time",
    "Infinity Vision",
  ]);
  assert.deepEqual(
    preferredLabels({ ...show, date: "2026-12-26", time: "14:46" }, prefs),
    ["Infinity Vision"],
  );
});
test("time windows include both endpoints and allow either to be blank", () => {
  assert.ok(inWindow("12:15", "12:15", "14:45"));
  assert.ok(inWindow("14:45", "12:15", "14:45"));
  assert.ok(inWindow("00:00", "", "01:00"));
  assert.ok(inWindow("23:59", "22:15", ""));
  assert.equal(
    preferredLabels(show, { date: "", start: "", end: "", formats: [] }).length,
    0,
  );
});
test("IMAX preference includes laser screenings", () => {
  assert.deepEqual(
    preferredLabels(
      { ...show, formats: ["IMAX with Laser"] },
      { formats: ["IMAX"] },
    ),
    ["IMAX"],
  );
});
