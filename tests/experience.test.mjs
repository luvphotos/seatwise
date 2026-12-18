import test from "node:test";
import assert from "node:assert/strict";
import {
  attributes,
  facets,
  partition,
  toggleExperience,
  summary,
} from "../web/experience.mjs";
const rows = [
  ["Dolby Cinema", "Infinity Vision"],
  ["IMAX with Laser"],
  ["RPX", "Infinity Vision"],
  ["Standard", "RealD 3D"],
].map((formats, id) => ({
  id,
  formats,
  time: "17:30",
  amenities: id < 2 ? "Recliner Seats" : "",
}));
const filter = {
  venue: () => true,
  picks: ["Dolby Cinema", "IMAX", "Recliners"],
};
const chip = (picks, tag) =>
  facets(rows, picks)
    .sections.flatMap((s) => s.chips)
    .find((c) => c.tag === tag);
test("union within a section, intersection across sections", () => {
  assert.deepEqual(
    partition(rows, filter).exact.map((s) => s.id),
    [0, 1],
  );
  assert.equal(facets(rows, [...filter.picks, "Infinity Vision"]).total, 1);
  assert.equal(facets(rows, ["Infinity Vision"]).total, 2);
  assert.equal(chip(["Recliners"], "RPX"), undefined);
});
test("automatic certification doesn't restrict future choices", () => {
  assert.equal(chip(["Dolby Cinema"], "Infinity Vision").state, "included");
  assert.equal(chip(["Dolby Cinema", "IMAX"], "Infinity Vision").state, "some");
  assert.equal(chip(["Infinity Vision"], "Infinity Vision").state, "required");
  assert.equal(chip(["Dolby Cinema"], "IMAX").count, 1);
});
test("do not guess seating or presentation from absent tags", () => {
  const tags = attributes(rows[2]);
  assert(!tags.has("Traditional") && !tags.has("2D"));
  assert(attributes(rows[1]).has("Laser"));
  assert(attributes(rows[3]).has("3D"));
});
test("alternatives preserve seating and presentation and limit time changes", () => {
  const result = partition(rows, {
    ...filter,
    from: "18:00",
    venue: (s) => s.id === 0,
  });
  assert.equal(result.exact.length, 0);
  assert.deepEqual(
    result.alternatives.map((s) => s.id),
    [0, 1],
  );
  assert.deepEqual(result.alternatives[1].reasons, [
    "30 min outside your window",
    "Different theater",
  ]);
  assert.equal(
    partition(rows, { ...filter, from: "19:00" }).alternatives.length,
    0,
  );
  assert.equal(
    partition(rows, { ...filter, picks: ["3D"] }).alternatives.length,
    0,
  );
});
test("shared features are included even when the theater already narrows the search", () => {
  const chips = facets(rows.slice(0, 2), []).sections.flatMap((s) => s.chips);
  const seats = chips.find((c) => c.tag === "Recliners");
  assert.equal(seats.state, "included");
  assert.equal(seats.manual, false);
  assert.equal(chips.find((c) => c.tag === "IMAX").state, "");
});

test("excluded features stay out of exact and next-best results", () => {
  const excluded = ["IMAX", "3D"];
  const result = partition(rows, {
    ...filter,
    picks: ["Dolby Cinema"],
    excluded,
  });
  assert.deepEqual(
    result.exact.map((s) => s.id),
    [0],
  );
  assert.deepEqual(
    result.alternatives.map((s) => s.id),
    [2],
  );
  assert.equal(facets(rows, [], excluded).total, 2);
  assert.deepEqual(
    partition(rows, { ...filter, picks: [], excluded }).exact.map((s) => s.id),
    [0, 2],
  );
  assert.equal(summary([], excluded), "Exclude IMAX, 3D");
});
test("an exclusion overrides every included screen and the live count stays in sync", () => {
  const picks = ["IMAX", "Dolby Cinema", "RPX"],
    excluded = ["Infinity Vision"];
  const result = partition(rows, { ...filter, picks, excluded });
  assert.deepEqual(
    result.exact.map((s) => s.id),
    [1],
  );
  const displayed = facets(rows, picks, excluded);
  assert.equal(displayed.total, result.exact.length);
  assert.equal(
    displayed.sections
      .flatMap((s) => s.chips)
      .find((c) => c.tag === "Infinity Vision").state,
    "excluded",
  );
  assert.equal(
    summary(picks, excluded),
    "IMAX or Dolby Cinema or RPX · Exclude Infinity Vision",
  );
});
test("excluded options remain removable even if nothing matches", () => {
  const { sections, total } = facets(
    rows,
    [],
    ["Recliners", "Infinity Vision", "3D"],
  );
  assert.equal(total, 0);
  assert.equal(
    sections.flatMap((s) => s.chips).filter((c) => c.state === "excluded")
      .length,
    3,
  );
});
test("an option can be moved between include and exclude or removed without changing the original", () => {
  const initial = { picks: ["IMAX", "3D"], excluded: ["RPX"] };
  const next = toggleExperience(initial, "3D", true);
  assert.deepEqual(next, { picks: ["IMAX"], excluded: ["RPX", "3D"] });
  assert.deepEqual(toggleExperience(next, "3D", false), initial);
  assert.deepEqual(toggleExperience(next, "3D", true), {
    picks: ["IMAX"],
    excluded: ["RPX"],
  });
  assert.deepEqual(initial, { picks: ["IMAX", "3D"], excluded: ["RPX"] });
});
