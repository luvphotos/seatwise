import test from "node:test";
import assert from "node:assert/strict";
import { previewFill, seatFill, seatColors } from "../web/maps.js";
import { takenSymbol, seatSymbol } from "../web/seat-icons.mjs";

test("emblems match the release and use a cross for other movies", () => {
  assert.equal(takenSymbol("Avengers: Doomsday (2026)"), "avengers");
  assert.equal(takenSymbol("Dune: Part Three"), "worm");
  assert.equal(
    takenSymbol("The Hunger Games: Sunrise on the Reaping (2026)"),
    "sunrise",
  );
  for (const title of [
    "Avengers: Endgame",
    "Dune: Part Two",
    "The Hunger Games",
    "",
    undefined,
  ])
    assert.equal(takenSymbol(title), "cross");
});

test("emblems only replace unavailable seats in availability mode", () => {
  const open = { type: "standard", status: "A", quality: 96 };
  const reserved = { ...open, status: "R" };
  assert.equal(seatSymbol(open, false, "avengers"), undefined);
  assert.equal(seatSymbol(reserved, false, "avengers"), "avengers");
  assert.equal(seatSymbol(reserved, true, "avengers"), undefined);
  assert.equal(seatFill(open, false, false), "#4aa7f6");
  assert.equal(seatFill(open, true, false), seatColors.chosen);
  assert.equal(seatFill(reserved, false, false), "#999ea3");
  assert.equal(seatFill(reserved, false, true), "#292f37");
});

test("wheelchair and companion markers stay distinct for every movie", () => {
  for (const type of ["companion", "wheelchair"]) {
    for (const hot of [true, false]) {
      const s = { type, accessible: true, status: "A" };
      assert.equal(seatFill(s, false, hot), "#0047ba");
      assert.equal(seatSymbol(s, hot, "avengers"), type);
      s.status = "R";
      assert.equal(seatFill(s, false, hot), "#2a2a2a");
      assert.equal(seatSymbol(s, hot, "avengers"), type);
    }
  }
});

test("previews use gray seats and highlight only the recommended open group", () => {
  for (const type of ["standard", "companion", "wheelchair"]) {
    const seat = { type, status: "A" };
    assert.equal(previewFill(seat, false), "#92979e");
    assert.equal(previewFill(seat, true), "#ffffff");
    seat.status = "R";
    assert.equal(previewFill(seat, false), "#33373d");
    assert.equal(previewFill(seat, true), "#33373d");
  }
});
