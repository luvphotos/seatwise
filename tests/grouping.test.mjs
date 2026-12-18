import test from "node:test";
import assert from "node:assert/strict";
import { rank, prepare, centerCell } from "../web/ranking.mjs";
import { groupLabel, placementName } from "../web/grouping.mjs";
import { normalizeMap } from "../web/live-map.mjs";
const show = { format: "Standard", amenities: "", miles: 1 };
function seats(rows) {
  const data = rows.flatMap((line, row) =>
    Array.from(line, (c, column) =>
      c === " "
        ? []
        : [
            {
              row,
              column,
              id: String.fromCharCode(65 + row) + (column + 1),
              status: c === "x" ? "R" : "A",
              type: c === "w" ? "companion" : "standard",
              x: column * 10,
              y: row * 15,
              width: 10,
              height: 10,
            },
          ],
    ).flat(),
  );
  return prepare(normalizeMap("test", { seats: data }, 0));
}
const run = (map, party, flex, extra = {}) =>
  rank(show, map, {
    party,
    radius: 10,
    access: true,
    weights: [35, 20, 10, 10, 25],
    zone: "anywhere",
    flex,
    ...extra,
  });
test("side by side is the default and beats splitting in the same room", () => {
  const map = seats(["aa", "aa"]);
  assert.equal(run(map, 4), undefined);
  const pair = run(map, 4, { aligned: true, minBlock: 2 });
  assert.equal(groupLabel(pair), "A1–A2 + B1–B2");
  assert.equal(placementName(pair), "Directly behind");
  assert.equal(pair.groups.length, 1);
  assert.equal(run(map, 2, { aligned: true }).split, 0);
  assert.equal(
    run(seats(["aaa", "a"]), 4, { aligned: true, minBlock: 2 }),
    undefined,
  );
});
test("alignment, diagonal, and distance are independent", () => {
  const shifted = seats(["aa", "xaa"]);
  assert.equal(run(shifted, 4, { aligned: true }), undefined);
  assert.equal(run(shifted, 4, { diagonal: true }).kind, "diagonal");
  const far = seats(["aa", "xx", "aa"]);
  assert.equal(run(far, 4, { aligned: true }), undefined);
  assert.equal(run(far, 4, { aligned: true, rows: 2 }).distance, 2);
});
test("an aisle is different from one or two intervening seats", () => {
  const gap = seats(["aaxxaa"]),
    aisle = seats(["aa aa"]);
  assert.equal(run(gap, 4, { gap: true }), undefined);
  assert.equal(run(gap, 4, { aisle: true }), undefined);
  assert.equal(run(gap, 4, { gap: true, spaces: 2 }).distance, 2);
  assert.equal(run(aisle, 4, { gap: true }), undefined);
  assert.equal(run(aisle, 4, { aisle: true }).kind, "aisle");
  assert.equal(run(seats(["aa     aa"]), 4, { aisle: true }), undefined);
});
test("hard seat requirements apply to every seat in both blocks", () => {
  const map = seats(["aa", "aw"]);
  assert.equal(run(map, 4, { aligned: true }), undefined);
  assert.equal(
    run(map, 4, { aligned: true }, { access: false }).group.length,
    4,
  );
  const cells = Array(192).fill(1);
  cells[map.byId.get("B2").cell] = 3;
  assert.equal(
    run(map, 4, { aligned: true }, { access: false, cells, zone: "custom" }),
    undefined,
  );
});
test("near center adds one grid step, never the front of the room", () => {
  const map = seats(
    Array.from({ length: 12 }, (_, i) =>
      i === 6 ? "xxxaxxxxxxxxxxxx" : "xxxxxxxxxxxxxxxx",
    ),
  );
  assert.equal(run(map, 1, null, { zone: "center" }), undefined);
  assert.equal(run(map, 1, null, { zone: "nearby" }).group[0].id, "G4");
  assert.equal(centerCell(7, 1), false);
});
test("separate seats are opt-in, list each seat and preserve hard zones", () => {
  const map = seats(["axaxa", "axwxax"]);
  assert.equal(run(map, 5, { aligned: true, gap: true }), undefined);
  const r = run(map, 5, { separate: true });
  assert.equal(r.kind, "separate");
  assert.equal(new Set(r.group).size, 5);
  assert.equal(groupLabel(r).split(", ").length, 5);
  assert.ok(!r.group.some((s) => s.accessible));
  assert.equal(run(map, 5, { separate: true }, { zone: "center" }), undefined);
  assert.equal(run(seats(["aaaa"]), 4, { separate: true }).split, 0);
});
