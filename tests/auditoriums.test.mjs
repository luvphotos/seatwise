import test from "node:test";
import assert from "node:assert/strict";
import { roomKey, scoreSeats } from "../web/auditoriums.mjs";
import { prepare, rank } from "../web/ranking.mjs";
import { seatColors, seatFill, qualityBand } from "../web/maps.js";
const show = {
  name: "Sample",
  address: "Street",
  format: "Standard",
  miles: 2,
};
const prefs = {
  zone: "anywhere",
  radius: 5,
  party: 1,
  weights: [100, 0, 0, 0, 0],
};
function room() {
  const seats = [0, 10, 30, 40].flatMap((y, i) =>
    [0, 1, 2].map((column) => ({
      row: i,
      column,
      x: column * 10,
      y,
      width: 10,
      height: 10,
      id: "ABCD"[i] + column,
      status: "A",
    })),
  );
  return prepare({
    room: 5,
    layout: { seats },
    runs: ["A", "B", "C", "D"].map((row) => [0, 1, 2].map((n) => row + n)),
  });
}
test("layout keys ignore availability, listings and seat order but isolate rooms, venues and changes", () => {
  const map = room();
  const key = roomKey(show, map);
  map.layout.seats.reverse();
  map.layout.seats[0].status = "R";
  assert.equal(roomKey({ ...show, movieTitle: "Other" }, map), key);
  assert.notEqual(roomKey({ ...show, address: "Other" }, map), key);
  assert.notEqual(roomKey(show, { ...map, room: 1 }), key);
  map.layout.seats[1].x += 5;
  assert.notEqual(roomKey(show, map), key);
});
test("an ideal row changes both colors and ranking without changing seat availability", () => {
  const m = room();
  const best = () => rank(show, m, prefs).group[0].id;
  assert.equal(best(), "C1");
  assert.equal(m.rows[2].depth, 0.6875);
  const first = m.byId.get("A1");
  const original = first.quality;
  scoreSeats(m, 0);
  assert.equal(best(), "A1");
  assert.equal(first.quality, 100);
  assert.equal(first.status, "A");
  scoreSeats(m, null);
  assert.equal(first.quality, original);
  assert.equal(best(), "C1");
});
test("rating colors preserve availability, accessibility and group markers", () => {
  const s = { status: "A", quality: 85 };
  assert.deepEqual(
    [100, 85, 84, 70, 69, 55, 54, 0].map((n) => qualityBand(n).name),
    ["Excellent", "Excellent", "Good", "Good", "Fair", "Fair", "Poor", "Poor"],
  );
  assert.equal(seatFill(s, false, true), qualityBand(85).color);
  assert.equal(seatFill(s, true, true), seatColors.chosen);
  assert.equal(seatFill(s, false, false), seatColors.available);
  assert.equal(
    seatFill({ ...s, accessible: true }, false, true),
    seatColors.accessible,
  );
  assert.equal(
    seatFill({ ...s, status: "R" }, false, true),
    seatColors.muted,
  );
});
