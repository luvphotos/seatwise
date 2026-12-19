import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../web/room-catalog.mjs";
import {
  hallSeats,
  matchChart,
  bestPosition,
  seatColor,
} from "../web/hall-model.mjs";
const room = catalog.find((p) => p.geometry);
const seats = hallSeats(room);
const chart = () => ({
  room: 13,
  layout: { seats: seats.map((s) => ({ id: s.id, index: s.i, status: "A" })) },
});
test("Lincoln Square positions preserve the chart numbers and accessible spaces", () => {
  assert.equal(seats.length, 520);
  assert.equal(new Set(seats.map((s) => s.id)).size, 520);
  assert.deepEqual(
    seats.filter((s) => s.wheelchair).map((s) => s.id),
    ["A28", "A27", "WC28", "WC27", "WC20", "WC19", "WC12", "WC11"],
  );
  assert.equal(seats.filter((s) => s.companion).length, 6);
  assert.ok(seats.every((s) => Number.isFinite(s.view.scores.overall)));
  assert.ok(seats[0].x < 0);
  const wide = hallSeats(room, 2.39);
  assert.ok(seats[0].view.top > wide[0].view.top);
  assert.equal(seats[0].view.span, wide[0].view.span);
});
test("availability requires matching room, position IDs and rows", () => {
  const m = chart();
  assert.equal(matchChart(room, seats, m).size, 520);
  assert.equal(matchChart(room, seats, { ...m, room: 1 }), null);
  m.layout.seats[2].index = 3;
  assert.equal(matchChart(room, seats, m), null);
  m.layout.seats.pop();
  assert.equal(matchChart(room, seats, m), null);
});
test("recommendations respect the showing, accessible positions and row boundaries", () => {
  const m = chart(),
    live = matchChart(room, seats, m);
  for (const s of live.values()) s.status = "R";
  for (const id of ["A1", "B35", "WC20", "M21"]) live.get(id).status = "A";
  assert.equal(bestPosition(seats, "pair", live), null);
  live.get("B34").status = "A";
  assert.equal(seats[bestPosition(seats, "pair", live)].id, "B35");
  assert.notEqual(
    seatColor(seats[0], "available", live),
    seatColor(seats[30], "available", live),
  );
  for (const strategy of [
    "comfort",
    "subtitles",
    "overall",
    "immersion",
    "aisle",
  ]) {
    const s = seats[bestPosition(seats, strategy, live)];
    assert.ok(!s.wheelchair && !s.companion);
    assert.equal(live.get(s.id).status, "A");
  }
});
