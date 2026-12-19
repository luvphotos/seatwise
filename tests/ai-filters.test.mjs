import test from "node:test";
import assert from "node:assert/strict";
import { change, chips, combine, editNote, facts, spread } from "../web/ai-filters.mjs";

const today = "2026-12-18";
const base = {
  movies: ["Dune (2026)"], start: "2026-12-19", end: "2026-12-20", zip: "11746",
  radius: "10", areas: [], earliest: "12:00", latest: "", formats: ["Dolby Cinema", "IMAX"],
  theaters: [], captions: "hide", open: ["sides"], party: 2, zone: "center",
  layouts: [], blocks: "", skip: 2, access: true,
};
const labels = (f) => chips(f, today).map((c) => c.label);

test("every choice Claude made becomes a chip", () => {
  assert.deepEqual(labels(base), [
    "Dune", "Dec 19–20", "11746 · 10 mi", "After 12 PM", "Dolby Cinema", "IMAX",
    "2 seats", "Center", "Skip front 2 rows", "Empty seats beside you",
  ]);
  assert.deepEqual(chips(null, today), []);
});

test("removing a chip drops only that choice", () => {
  const cut = (key) => change(base, chips(base, today).find((c) => c.key === key).cut);
  assert.deepEqual(cut("format:IMAX").formats, ["Dolby Cinema"]);
  assert.equal(labels(cut("movie:Dune (2026)"))[0], "Any movie");
  assert.equal(cut("time").earliest, "");
  // A search always needs dates, a place and a group size.
  for (const key of ["dates", "place", "party"])
    assert.ok(!chips(base, today).find((c) => c.key === key).cut);
});

test("edits never leave an impossible search", () => {
  assert.equal(change(base, { start: "2026-12-25" }).end, "2026-12-25");
  assert.equal(change(base, { end: "2026-12-18" }).start, "2026-12-18");
  assert.equal(change(base, { end: "2027-06-01" }).end, change(base, { end: "2027-07-01" }).end);
  assert.equal(Date.parse(change(base, { end: "2027-06-01" }).end) - Date.parse(change(base, { end: "2027-06-01" }).start), 99 * 86400000);
  assert.equal(change(base, { latest: "11:00" }).earliest, "");
  assert.deepEqual(change({ ...base, layouts: ["gap"] }, { party: 1 }).layouts, []);
  assert.equal(change({ ...base, blocks: "1:center|1:anywhere" }, { party: 3 }).blocks, "");
});

test("an edit is described in words", () => {
  const next = change(base, { formats: ["IMAX"], party: 3 });
  assert.equal(editNote(base, next, today), "Removed Dolby Cinema · Set 3 seats");
});

test("several lookups become one search", () => {
  const other = { ...base, movies: ["Other"], start: "2026-12-21", end: "2026-12-21", earliest: "", formats: [] };
  const all = combine([base, other]);
  assert.deepEqual(all.movies, ["Dune (2026)", "Other"]);
  assert.deepEqual([all.start, all.end], ["2026-12-19", "2026-12-21"]);
  // Only one lookup was limited, so neither limit describes them both.
  assert.deepEqual([all.earliest, all.formats], ["", []]);
});

test("Claude sees the filters without open choices", () => {
  const seen = facts(base);
  assert.equal(seen.location, "11746 within 10 mi");
  assert.equal(seen.zone, "center");
  assert.ok(!("theaters" in seen) && !("latest" in seen));
});

test("the first maps cover different days and theaters", () => {
  const s = (date, name, time) => ({ date, name, time });
  const order = spread([s("a", "X", "07:00"), s("a", "X", "18:30"), s("a", "Y", "09:00"), s("b", "X", "20:00")]);
  assert.deepEqual(order.map((x) => x.time), ["18:30", "09:00", "20:00", "07:00"]);
});

test("separate lookups for each place are shown together", () => {
  const find = { movies: ["A"], start: "2026-12-25", end: "2026-12-27", zip: "11375", radius: 15, earliest: "", latest: "", formats: [], theaters: [], avoid: [] };
  const areas = (...finds) => combine(finds.map((areas) => ({ ...find, areas }))).areas;
  assert.deepEqual(areas(["Manhattan"], ["Nassau", "Suffolk"]), ["Manhattan", "Nassau", "Suffolk"]);
  assert.deepEqual(areas([], ["Suffolk"]), ["Suffolk"]);
});
