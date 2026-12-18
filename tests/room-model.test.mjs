import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../web/room-catalog.mjs";
import { eyeView, findRoom, modelRows, viewReason, viewScore } from "../web/room-model.mjs";
import { scoreSeats, rowProfile } from "../web/auditoriums.mjs";
import { blend, qualityBand, seatColors, seatFill } from "../web/maps.js";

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
  assert.equal(modeled.flatMap((p) => p.centers).length, 438);
  const rooms = catalog.filter((p) => p.centers || p.geometry);
  for (const [venue, count] of [
    ["AMC Lincoln Square 13", 13],
    ["AMC Empire 25", 25],
  ]) {
    assert.deepEqual(
      rooms.filter((p) => p.venue === venue).map((p) => p.room),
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
  for (const p of catalog.filter((r) => !r.centers && !r.geometry)) {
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

// The live chart of the Lincoln Square IMAX: seats per row, 32.34 units apart
// in rows 61.6 units apart, with rows centered.
const imax = catalog.find((p) => p.geometry);
function imaxChart() {
  const counts = [31, 35, 38, 41, 42, 42, 42, 42, 42, 42, 42, 42, 39];
  const seats = counts.flatMap((n, index) =>
    Array.from({ length: n }, (_, i) => ({
      id: imax.labels[index] + (n - i),
      index,
      status: "A",
      x: 700 + (i - (n - 1) / 2) * 32.34,
      y: index * 61.6,
      width: 23.3,
      height: 23.3,
      offset: 0.5,
    })),
  );
  const map = { room: 13, rows: [...imax.labels].map((label) => ({ label })), layout: { seats } };
  map.profile = findRoom({ name: imax.venue, formats: ["IMAX 70mm"] }, map);
  map.optics = modelRows(map.profile, map);
  scoreSeats(map);
  return { map, seat: (id) => seats.find((s) => s.id === id) };
}

test("the IMAX room gives each of its 520 seats its own view", () => {
  const { map, seat } = imaxChart();
  assert.equal(map.layout.seats.length, 520);
  assert.ok(map.layout.seats.every((s) => Number.isFinite(s.view.meters) && s.quality === s.view.scores.overall));
  // Left and right mirror each other, and higher numbers are on the left.
  const [left, right] = [seat("K42"), seat("K1")].map((s) => s.view);
  assert.ok(left.side < -20 && right.side > 20);
  assert.ok(Math.abs(left.side + right.side) < 0.01 && left.scores.overall === right.scores.overall);
  // IMAX kept every seat within one screen width and 0.35 of one up front.
  const back = (id) => seat(id).view.meters * Math.cos((seat(id).view.tilt * Math.PI) / 180);
  assert.ok(back("A16") > 0.35 * 30.8 && back("M20") < 30.8);
  // Going back, the screen shrinks and the neck eases.
  const middle = [...imax.labels].map((_, i) => eyeView(imax, i, 0));
  for (let i = 1; i < middle.length; i++)
    assert.ok(middle[i].span < middle[i - 1].span && middle[i].top < middle[i - 1].top);
  assert.ok(seat("K21").quality >= 95 && seat("A16").quality < 55 && seat("M1").quality < 70);
  assert.match(viewReason(seat("K21").view), /comfortable and centered/);
  assert.match(viewReason(seat("A16").view), /look up a long way/);
  assert.match(viewReason(seat("K42").view), /left/);
});

test("the heat map can color one part of a detailed view, taken seats included", () => {
  const { seat } = imaxChart();
  const side = seat("M1"),
    color = blend;
  assert.equal(seatFill(side, false, "neck"), color(100));
  assert.equal(seatFill(side, false, "center"), color(side.view.scores.center));
  assert.equal(seatFill({ ...side, status: "R" }, false, "neck"), color(100));
  assert.equal(seatFill(side, true, "neck"), seatColors.chosen);
  assert.deepEqual([0, 62, 100].map(blend), ["#ff746d", "#ffbd53", "#33d691"]);
  assert.match(blend(70), /^#[0-9a-f]{6}$/);
  // Other rooms keep one overall score and gray out taken seats.
  const plain = { status: "A", quality: 72 };
  assert.equal(seatFill(plain, false, "neck"), qualityBand(72).color);
  assert.equal(seatFill({ ...plain, status: "R" }, false, true), seatColors.muted);
});
