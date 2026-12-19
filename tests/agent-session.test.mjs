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

test("the person can edit Claude's filters and take it back", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(raw, { headers: { "X-Checked": String(Date.now()) } }),
  );
  const shows = [
    show(1, "Example"),
    { ...show(2, "Example"), time: "13:00", displayTime: "1:00 PM" },
    show(3, "Other"),
  ];
  const agent = createAgent({
    seed: () => structuredClone(filters),
    source: () => ({ shows, key: "k", time: Date.now(), maps: new Map(), rows: [], stats: {} }),
    brand: () => "Other",
    today,
    auditoriums: { ready: Promise.resolve(), apply() {} },
    listingQuery: () => "k",
    paint() {},
    inspect() {},
  });
  const replies = [
    // Looking at everything first doesn't make it a search for any movie.
    ["find_showtimes", { start: today, end: today, movie: "", formats: [], areas: [], zip: "", radius: 0 }],
    ["find_showtimes", { start: today, end: today, movie: "Example", formats: [], areas: [], zip: "", radius: 0, earliest: "18:00" }],
    ["check_seats", { showtimes: ["s2"], party: 2, zone: "center", show_map: false }],
    ["show_results", { picks: ["s2.1"], reply: "Here." }],
  ];
  const signal = new AbortController().signal;
  const seen = [];
  let body;
  const ask = (script) =>
    agent.converse({
      text: "tonight after 6",
      history: [],
      displayed: [],
      signal,
      onBrief: (b) => seen.push(b),
      api: async (_, sent) => {
        body ??= sent;
        const [name, input] = script.shift();
        return Response.json({ content: [{ type: "tool_use", id: "t" + script.length, name, input }] });
      },
    });
  const turn = await ask(replies);
  assert.deepEqual(turn.previous, { brief: null });
  // Each step reports what it set, before the answer arrives.
  assert.equal(seen[1].earliest, "18:00");
  assert.equal(seen.at(-1).zone, "center");
  const first = agent.brief();
  assert.deepEqual([first.movies, first.party], [["Example"], 2]);
  assert.equal(agent.edited(), false);

  const edit = await agent.refine({ ...first, earliest: "", party: 3 }, signal);
  assert.deepEqual(agent.top().map((r) => r.id).sort(), [id(1), id(2)]);
  assert.ok(agent.top().every((r) => r.group.length === 3));
  assert.deepEqual(edit.previous.brief, first);
  assert.equal(agent.edited(), true);
  const { data } = agent.context([]);
  assert.deepEqual(data.changedByPerson.sort(), ["earliest", "party"]);
  assert.equal(data.currentFilters.party, 3);

  // An edit nothing fits leaves the search alone.
  await assert.rejects(agent.refine({ ...first, earliest: "23:00" }, signal), /No showtimes fit/);
  assert.equal(agent.brief().party, 3);

  await agent.restore(edit.previous, signal);
  assert.deepEqual(agent.brief(), first);
  assert.deepEqual(agent.top().map((r) => r.id), [id(1)]);
  assert.equal(agent.edited(), false);
  assert.equal((await agent.restore({ brief: null }, signal)).matches, false);
  assert.equal(agent.brief(), null);
});

test("a follow-up clears cards its search no longer covers", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(raw, { headers: { "X-Checked": String(Date.now()) } }),
  );
  const shows = [
    show(1, "Example"),
    { ...show(2, "Example"), name: "AMC Loews Stony Brook 17" },
    { ...show(3, "Example"), time: "13:00" },
  ];
  const agent = createAgent({
    seed: () => structuredClone(filters),
    source: () => ({ shows, key: "k", time: Date.now(), maps: new Map(), rows: [], stats: {} }),
    brand: () => "Other",
    today,
    auditoriums: { ready: Promise.resolve(), apply() {} },
    listingQuery: () => "k",
    paint() {},
    inspect() {},
  });
  const ask = (script) =>
    agent.converse({
      text: "x", history: [], displayed: [], signal: new AbortController().signal,
      api: async () => {
        const [name, input] = script.shift();
        return Response.json({ content: [{ type: "tool_use", id: "t" + script.length, name, input }] });
      },
    });
  const find = { start: today, end: today, movie: "Example", formats: [], areas: [], zip: "", radius: 0 };
  // IDs follow start time, then theater name, so s3 is Cinema 1.
  const check = { party: 2, zone: "center", show_map: false };
  const ids = () => agent.top().map((r) => r.id).sort();
  await ask([
    ["find_showtimes", find],
    ["check_seats", { ...check, showtimes: ["s1", "s2", "s3"] }],
    ["show_results", { picks: ["s3.1"], reply: "Here." }],
  ]);
  assert.deepEqual(ids(), [id(1), id(2), id(3)]);
  await ask([
    ["find_showtimes", { ...find, earliest: "18:00", exclude_theaters: ["Stony Brook"] }],
    ["check_seats", { ...check, showtimes: ["s3"] }],
    ["show_results", { picks: ["s3.1"], reply: "Here." }],
  ]);
  assert.deepEqual(ids(), [id(1)]);
  assert.deepEqual(agent.brief().avoid, ["Stony Brook"]);
  assert.deepEqual([agent.progress().checked, agent.progress().total], [1, 1]);
  // Looking closer without a new search keeps the board.
  await ask([
    ["check_seats", { ...check, party: 3, showtimes: ["s3"] }],
    ["show_results", { picks: ["s3.1"], reply: "Here." }],
  ]);
  assert.deepEqual(ids(), [id(1)]);
  // Taking the filter off brings the theater back.
  await agent.refine({ ...agent.brief(), avoid: [] }, new AbortController().signal);
  assert.deepEqual(ids(), [id(1), id(2)]);
});

test("the filters go on to every remaining showtime after the picks", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(raw, { headers: { "X-Checked": String(Date.now()) } }),
  );
  const shows = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
    ...show(n, "Example"),
    time: n === 7 ? "07:30" : "19:00",
  }));
  const agent = createAgent({
    seed: () => structuredClone(filters),
    source: () => ({ shows, key: "k", time: Date.now(), maps: new Map(), rows: [], stats: {} }),
    brand: () => "Other",
    today,
    auditoriums: { ready: Promise.resolve(), apply() {} },
    listingQuery: () => "k",
    paint() {},
    inspect() {},
  });
  const signal = new AbortController().signal;
  const script = [
    ["find_showtimes", { start: today, end: today, movie: "Example", formats: [], areas: [], zip: "", radius: 0, earliest: "12:00" }],
    ["check_seats", { party: 2, zone: "center", show_map: false, showtimes: ["s1", "s2", "s3", "s4"] }],
    ["show_results", { picks: ["s1.1", "s2.1", "s3.1", "s4.1"], reply: "Here." }],
  ];
  const turn = await agent.converse({
    text: "everything after 12 pm", history: [], displayed: [], signal,
    api: async () => {
      const [name, input] = script.shift();
      return Response.json({ content: [{ type: "tool_use", id: "t" + script.length, name, input }] });
    },
  });
  assert.equal(turn.matches.length, 4);
  assert.equal(agent.canLoad(), true);
  await agent.rest(signal);
  const { checked, total, count } = agent.progress();
  // The 7:30 AM showing never appears.
  assert.deepEqual([checked, total, count], [6, 6, 6]);
  assert.equal(agent.canLoad(), false);
});
