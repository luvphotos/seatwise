import test from "node:test";
import assert from "node:assert/strict";
import {
  shortlist,
  referencedMatches,
  shortcut,
  nearbyTime,
} from "../web/chat-context.mjs";
import { partition } from "../web/experience.mjs";

const showing = (id, patch = {}) => ({
  id,
  name: "Cinema " + id,
  date: "2026-12-21",
  time: "19:30",
  displayTime: "7:30 PM",
  score: 85,
  seat: 78,
  room: 75,
  miles: 8,
  busy: 50,
  format: "Standard",
  group: [{ id: "H1" }, { id: "H2" }],
  map: {
    layout: {
      seats: [
        { status: "A" },
        { status: "A" },
        { status: "R" },
        { status: "R" },
      ],
    },
  },
  ...patch,
});
test("comparisons include winners outside the first three without sending raw maps", () => {
  const rows = [
    showing(1),
    showing(2),
    showing(3),
    showing(4, { busy: 25 }),
    showing(5, { seat: 92, room: 95, miles: 1 }),
    showing(6, { date: "2026-12-20", time: "22:00", displayTime: "10:00 PM" }),
  ];
  const { choices, matches } = shortlist(rows);
  assert.equal(matches.filter((r) => r.shown).length, 3);
  assert.deepEqual(matches.find((m) => m.theater === "Cinema 4").bestFor, [
    "leastUnavailable",
  ]);
  assert.deepEqual(matches.find((m) => m.theater === "Cinema 5").bestFor, [
    "seatQuality",
    "room",
    "closest",
  ]);
  assert.deepEqual(matches.find((m) => m.theater === "Cinema 6").bestFor, [
    "earliest",
  ]);
  assert.equal(matches[0].available, 2);
  assert.equal(matches[0].capacity, 4);
  assert.ok(matches.every((r) => !("map" in r) && !("id" in r)));
  assert.deepEqual(referencedMatches([4, 0, 4, "2", 99, 1, 6, 3], choices), [
    choices[3],
    choices[0],
    choices[5],
  ]);
});
test("the first and second cards stay in the displayed order and area searches omit distances", () => {
  const rows = [1, 2, 3, 4].map((i) =>
    showing(i, { area: "Queens", miles: null }),
  );
  const { matches } = shortlist(rows, [3, 1]);
  assert.deepEqual(
    matches.filter((m) => m.shown).map((m) => m.theater),
    ["Cinema 3", "Cinema 1"],
  );
  assert.ok(
    matches.every(
      (r) => r.location === "Queens" && !r.bestFor.includes("closest"),
    ),
  );
});
test("local commands only accept a pending proposal with an unqualified yes", () => {
  const suggestion = { changes: [{ field: "zone", value: "nearby" }] };
  assert.equal(shortcut("Yup!", { suggestion }), suggestion);
  assert.equal(shortcut("yes", { more: true }), undefined);
  assert.equal(shortcut("yes but after six", { suggestion }), undefined);
  assert.equal(shortcut("undo", {}), undefined);
  assert.deepEqual(shortcut("Undo that.", { undo: {} }), { undo: true });
  assert.deepEqual(shortcut("check more showtimes", { more: true }), {
    more: true,
  });
});
test("the closest time suggestion retains all theater, format and exclusion rules", () => {
  const shows = [
    showing(1, { time: "18:57", format: "3D" }),
    showing(2, { time: "18:58" }),
    showing(3, { time: "20:10", displayTime: "8:10 PM" }),
    showing(4, { time: "18:35" }),
  ];
  const { alternatives } = partition(shows, {
    picks: ["Standard"],
    excluded: ["3D"],
    from: "19:00",
    to: "20:00",
    venue: (s) => s.id !== 2,
  });
  const option = nearbyTime(alternatives, {
    strictTime: true,
    earliest: "19:00",
    latest: "20:00",
  });
  assert.equal(option.show.id, 3);
  assert.deepEqual(option.suggestion.changes, [
    { field: "latest", value: "20:10" },
    { field: "strictTime", value: "true" },
  ]);
  assert.equal(nearbyTime(alternatives, { strictTime: false }), undefined);
});

test("full scans are distinct from one batch and preserve compound requests for the assistant", () => {
  for (const text of [
    "check everything",
    "Check all remaining",
    "load all showtimes",
  ]) {
    assert.deepEqual(shortcut(text, {}), { all: true, changes: [] });
  }
  assert.equal(shortcut("AMC only check all times", {}), undefined);
  assert.equal(shortcut("compare all results", {}), undefined);
});

test("unlisted recliners remain unconfirmed in the evidence", () => {
  const { matches } = shortlist([
    showing("1", { amenities: "" }),
    showing("2", { amenities: "Power recliners" }),
  ]);
  assert.deepEqual(
    matches.map((m) => m.recliners),
    ["unconfirmed", "listed"],
  );
});
