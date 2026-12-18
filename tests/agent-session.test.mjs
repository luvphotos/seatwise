import test from "node:test";
import assert from "node:assert/strict";
import { createAgent } from "../web/agent-session.js";
import { normalizeMap } from "../web/live-map.mjs";
import { prepare } from "../web/ranking.mjs?v=5";

const today = "2026-12-18";
const filters = {
  movie: "Example", party: 2, brands: [], theaters: [], areas: [], zip: "10001",
  radius: "5", start: today, end: today, preferredDate: "", earliest: "", latest: "",
  strictTime: false, picks: [], excluded: [], preferredFormats: [], layouts: [],
  rows: 1, spaces: 1, minBlock: 1, minSeat: "0", minRoom: "0", crowd: "100",
  zone: "anywhere", access: true, sides: false, front: false, behind: false,
  heated: false, skip: "0", recline: "", blocks: "", bounds: "", objective: "",
  hideOpenCaptions: true,
};
const raw = {
  seats: Array.from({ length: 40 }, (_, i) => ({
    id: "ABCD"[Math.floor(i / 10)] + ((i % 10) + 1),
    row: Math.floor(i / 10), column: i % 10, x: (i % 10) * 12,
    y: Math.floor(i / 10) * 12, width: 10, height: 10, status: "A", type: "regular",
  })),
};
const id = (n) => "v2-" + String(n).repeat(64);
const show = (n, movieTitle) => ({
  id: id(n), movieTitle, name: "Cinema " + n, date: today, time: "19:00",
  displayTime: "7:00 PM", format: "Standard", formats: ["Standard"],
  amenities: "Reserved seating", miles: 1, lat: 40.7, lon: -74,
});

test("picks from two movies and the manual search all become cards", async (t) => {
  const now = () => Math.floor(Date.now() / 1000);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(raw, { headers: { "X-Checked": String(Date.now()) } }),
  );
  const shows = [show(1, "Example"), show(2, "Example"), show(3, "Other")];
  // Showing 2 was already on screen from the manual search.
  const map = prepare(normalizeMap(id(2), raw, now()));
  const group = { group: [map.byId.get("C5"), map.byId.get("C6")], seat: 90, score: 88, split: 0, kind: "together" };
  const manual = { ...shows[1], map, busy: 0, room: 50, groups: [group], ...group };
  const painted = [];
  const agent = createAgent({
    seed: () => structuredClone(filters),
    source: () => ({ shows, key: "k", time: Date.now(), maps: new Map(), rows: [manual], stats: {} }),
    brand: () => "Other",
    today,
    auditoriums: { ready: Promise.resolve(), apply() {} },
    listingQuery: () => "k",
    paint: (state) => painted.push(state?.results.map((r) => r.id)),
    inspect() {},
  });
  const replies = [
    ["find_showtimes", { movie: "", formats: [], areas: [], zip: "", radius: 0 }],
    ["check_seats", { showtimes: ["s2", "s3"], party: 2, zone: "center", show_map: true }],
    ["show_results", { picks: ["s3: B9, B8", "s1.1", "s2.1"], reply: "Here." }],
  ];
  const turn = await agent.converse({
    text: "anything tonight",
    history: [],
    displayed: [id(2)],
    signal: new AbortController().signal,
    api: async () => {
      const [name, input] = replies.shift();
      return Response.json({ content: [{ type: "tool_use", id: "t" + replies.length, name, input }] });
    },
  });
  // s1 is the manual card; s2 and s3 came from the search.
  assert.deepEqual(turn.matches.map((m) => m.id), [id(3), id(2), id(1)]);
  assert.deepEqual(turn.matches[0].group.map((s) => s.id), ["B8", "B9"]);
  // The board changes once, when the answer is ready.
  assert.deepEqual(painted, [[id(3), id(2), id(1)]]);
  assert.equal(agent.currentMovie(), "Other");
  assert.equal(agent.inspect(turn.matches[1]), true);
});
