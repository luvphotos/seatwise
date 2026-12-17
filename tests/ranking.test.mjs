import test from "node:test";
import assert from "node:assert/strict";
import { prepare, rank } from "../web/ranking.mjs";
const show = { miles: 2, format: "Standard", amenities: "" };
const prefs = {
  weights: [35, 20, 10, 10, 25],
  party: 2,
  radius: 5,
  zone: "custom",
  cells: Array(192).fill(0),
  access: true,
};
const map = prepare({
  layout: {
    seats: Array.from({ length: 6 }, (_, i) => ({
      id: String(i),
      row: 1,
      column: i,
      x: i * 10,
      width: 10,
      height: 10,
      status: i === 5 ? "R" : "A",
      type: i === 0 ? "companion" : "standard",
    })),
  },
  runs: [["0", "1", "2", "3", "4"]],
});
test("a single excluded seat rules out every group using it", () => {
  const cells = [...prefs.cells];
  cells[map.byId.get("2").cell] = 3;
  const r = rank(show, map, { ...prefs, cells });
  assert.deepEqual(
    r.group.map((s) => s.id),
    ["3", "4"],
  );
  assert.equal(r.groups.length, 1);
  assert.equal(rank(show, map, { ...prefs, cells, sides: true }), undefined);
});
test("a preferred area can outweigh geometric center", () => {
  const cells = [...prefs.cells];
  for (const id of ["3", "4"]) cells[map.byId.get(id).cell] = 1;
  assert.deepEqual(
    rank(show, map, { ...prefs, cells, weights: [0, 0, 0, 0, 100] }).group.map(
      (s) => s.id,
    ),
    ["3", "4"],
  );
});
test("unknown recliners cannot satisfy a requirement", () => {
  assert.equal(rank(show, map, { ...prefs, recline: "require" }), undefined);
  assert.ok(
    rank({ ...show, amenities: "Recliner Seats" }, map, {
      ...prefs,
      recline: "require",
    }),
  );
  assert.equal(rank(show, map, { ...prefs, crowd: 10 }), undefined);
});
