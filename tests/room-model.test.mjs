import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../web/room-catalog.mjs";
import { findRoom, modelRows, viewScore } from "../web/room-model.mjs";
import { scoreSeats, rowProfile } from "../web/auditoriums.mjs";

const modeled = catalog.filter((p) => p.centers);
const chart = (p) => ({
  room: p.room,
  rows: [...p.labels].map((label) => ({ label })),
  layout: {
    seats: Array.from({ length: p.seats }, (_, i) => ({
      index: i % p.labels.length,
      offset: 0.5,
      status: "A",
    })),
  },
});

test("catalog covers every numbered auditorium with distinct sources and ordered row metrics", () => {
  assert.equal(catalog.length, 41);
  assert.equal(new Set(catalog.map((p) => p.source)).size, 41);
  assert.equal(modeled.flatMap((p) => p.centers).length, 450);
  for (const [venue, count] of [
    ["AMC Lincoln Square 13", 13],
    ["AMC Empire 25", 25],
  ]) {
    assert.deepEqual(
      modeled.filter((p) => p.venue === venue).map((p) => p.room),
      Array.from({ length: count }, (_, i) => i + 1),
    );
  }
  for (const p of catalog) {
    assert.match(p.source, /^https:\/\//);
    assert.ok(
      p.seats > 0 && p.screen.length === 2 && p.screen.every((n) => n > 0),
    );
    if (!p.centers) continue;
    assert.equal(p.centers.length, p.labels.length);
    assert.equal(new Set(p.labels).size, p.labels.length);
    for (const [i, [meters, span, tilt]] of p.centers.entries()) {
      assert.ok(
        meters > (i ? p.centers[i - 1][0] : 0),
        p.source + " " + p.labels[i],
      );
      assert.ok(span > 0 && span < 180 && Math.abs(tilt) < 90);
    }
    const map = chart(p);
    assert.equal(findRoom({ name: p.venue, format: p.format }, map), p);
    assert.equal(modelRows(p, map).length, p.centers.length);
  }
});
test("a model requires the right room, venue, compatible format, capacity and row labels", () => {
  const p = modeled[0],
    map = chart(p);
  assert.equal(
    findRoom({ name: "AMC Loews Lincoln Square 13", format: p.format }, map),
    p,
  );
  assert.equal(findRoom({ name: p.venue, format: "IMAX" }, map), undefined);
  assert.equal(findRoom({ name: "Other" }, map), undefined);
  assert.equal(findRoom({ name: p.venue }, {}), undefined);
  map.rows[1].label = "AA";
  assert.equal(modelRows(p, map), null);
  map.rows[1].label = "B";
  map.layout.seats.pop();
  assert.equal(modelRows(p, map), null);
  for (const variant of catalog.filter((v) => v.observedSeats)) {
    const m = chart(variant);
    m.layout.seats.length = variant.observedSeats;
    assert.ok(modelRows(variant, m));
    m.layout.seats.length += 1;
    assert.equal(modelRows(variant, m), null);
  }
});
test("screen-only records apply to explicit IMAX listings and never supply row scores", () => {
  for (const p of catalog.filter((r) => !r.centers)) {
    assert.equal(
      findRoom({ name: p.venue, format: "Standard" }, {}),
      undefined,
    );
    assert.equal(
      findRoom({ name: p.venue, formats: ["IMAX with Laser"] }, {}),
      p,
    );
    assert.equal(modelRows(p, {}), null);
  }
});
test("modeled scores respond to angle and position, independent of the saved ideal row", () => {
  const p = modeled[0],
    map = chart(p);
  map.profile = p;
  map.optics = modelRows(p, map);
  scoreSeats(map, 0);
  assert.equal(map.ideal, null);
  const [first] = map.layout.seats;
  assert.ok(first.quality < map.layout.seats[8].quality);
  assert.ok(viewScore(map.optics[8], 0.1, false) < map.layout.seats[8].quality);
  assert.equal(first.status, "A");
});
test("leading wheelchair identifiers do not replace the row letter", () => {
  const [row] = rowProfile([
    [
      { type: "wheelchair", id: "WC1", y: 0, height: 1 },
      { id: "C2", y: 0, height: 1 },
    ],
  ]);
  assert.equal(row.label, "C");
});
