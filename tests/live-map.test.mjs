import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMap } from "../web/live-map.mjs";
import { prepare } from "../web/ranking.mjs?v=5";
import { arrangementsFor, placementName } from "../web/grouping.mjs";
import { chosenSeats } from "../web/claude-agent.mjs";

// One row of seats. `at` gives each seat's place in seat widths, and `link`
// says whether the seat touches the next one.
const row = (places, link, taken = []) =>
  places.map((x, i) => ({
    id: "A" + (i + 1), row: 1, column: i, type: "regular",
    status: taken.includes(i + 1) ? "S" : "A",
    x: x * 10, y: 0, width: 10, height: 10,
    leftNeighbor: i && link(i - 1) ? "A" + i : null,
    rightNeighbor: i < places.length - 1 && link(i) ? "A" + (i + 2) : null,
  }));
const load = (seats) => prepare(normalizeMap("v2-x", { seats }, 0));
const groups = (map, size) =>
  [...arrangementsFor(map, size, {})].map((g) => g.group.map((s) => s.id).join());

test("a few linked wheelchair seats don't separate everyone else", () => {
  const map = load(row([0, 1.4, 2.8, 4.2, 5.6, 7, 8.4, 9.8], (i) => i === 0));
  assert.deepEqual(map.runs.map((r) => r.length), [8]);
  assert.equal(groups(map, 5).length, 4);
});

test("bigger groups sit across recliner pairs, but never across an aisle", () => {
  // Three pairs, an aisle, then two pairs.
  const places = [0, 1.1, 2.8, 3.9, 5.6, 6.7, 9.5, 10.6, 12.3, 13.4];
  const map = load(row(places, (i) => i % 2 === 0));
  // Two people still share one pair.
  assert.equal(groups(map, 2).length, 5);
  assert.ok(!groups(map, 2).includes("A2,A3"));
  assert.deepEqual(groups(map, 5), ["A1,A2,A3,A4,A5", "A2,A3,A4,A5,A6"]);
  assert.equal(groups(map, 4).length, 4);
  const [g] = arrangementsFor(map, 4, {});
  assert.equal(placementName(g), "Side by side in pairs");
  const show = { name: "AMC", displayTime: "7:00 PM" };
  assert.equal(chosenSeats(map, show, "A1, A2, A3, A4, A5", { party: 5 }).group.length, 5);
  assert.throws(() => chosenSeats(map, show, "A2, A3", { party: 2 }), /next to each other/);
  assert.throws(() => chosenSeats(map, show, "A4, A5, A6, A7", { party: 4 }), /next to each other/);
  // A taken seat still breaks the row.
  assert.deepEqual(groups(load(row(places, (i) => i % 2 === 0, [3])), 4), ["A7,A8,A9,A10"]);
});

test("long linked rows keep using the provider's links", () => {
  const map = load(row([0, 1.1, 2.2, 3.3, 5, 6.1, 7.2, 8.3], (i) => i !== 3));
  assert.equal(map.pairs, undefined);
  assert.equal(groups(map, 5).length, 0);
});

test("a sold-out showing without a map keeps its reason", () => {
  assert.deepEqual(normalizeMap("v2-x", { seats: [], soldOut: true }, 5), {
    id: "v2-x",
    unavailable: true,
    soldOut: true,
    checked: 5,
  });
  assert.equal("soldOut" in normalizeMap("v2-x", { seats: [] }, 5), false);
});
