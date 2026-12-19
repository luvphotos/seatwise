import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../web/room-catalog.mjs";
import { hallSeats, matchChart } from "../web/hall-model.mjs";
import { openSeats } from "../web/live-map.mjs";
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
test("the open seat count names wheelchair and companion seats", () => {
  const seat = (status, type = "regular") => ({ status, type });
  assert.equal(
    openSeats([seat("R"), seat("R")]),
    "No seats are open right now.",
  );
  assert.equal(openSeats([seat("A"), seat("R")]), "1 of 2 seats is open.");
  assert.equal(
    openSeats([seat("A"), seat("A", "wheelchair"), seat("A", "companion")]),
    "3 of 3 seats are open, including 2 wheelchair or companion.",
  );
});
