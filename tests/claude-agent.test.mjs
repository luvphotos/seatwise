import test from "node:test";
import assert from "node:assert/strict";
import {
  chosenSeats,
  createTools,
  lineup,
  titlesLike,
  describeOption,
  ends,
  hints,
  opening,
  rowMap,
  runTurn,
} from "../web/claude-agent.mjs";
import { normalizeMap } from "../web/live-map.mjs";
import { prepare } from "../web/ranking.mjs?v=5";

const today = "2026-12-18";
const filters = {
  movie: "",
  party: 2,
  brands: [],
  theaters: [],
  areas: ["Manhattan"],
  zip: "10001",
  radius: 5,
  start: today,
  end: today,
  preferredDate: "",
  earliest: "",
  latest: "",
  strictTime: false,
  picks: [],
  excluded: [],
  preferredFormats: [],
  layouts: [],
  rows: 1,
  spaces: 1,
  minBlock: 1,
  minSeat: 0,
  minRoom: 0,
  crowd: 100,
  zone: "anywhere",
  access: true,
  sides: false,
  front: false,
  behind: false,
  heated: false,
  skip: 0,
  recline: "",
  blocks: "",
  bounds: "",
  objective: "",
};
function room() {
  const seats = Array.from({ length: 60 }, (_, i) => ({
    id: String.fromCharCode(65 + Math.floor(i / 10)) + (i % 10),
    row: Math.floor(i / 10),
    column: i % 10,
    // An aisle after the fifth seat in every row.
    x: (i % 10) * 12 + (i % 10 >= 5 ? 20 : 0),
    y: Math.floor(i / 10) * 12,
    width: 10,
    height: 10,
    status: i === 25 ? "S" : "A",
    type: i === 26 ? "wheelchair" : "regular",
  }));
  return prepare(normalizeMap("map", { seats }, 1));
}
function show(i, overrides = {}) {
  return {
    id: "v2-" + String(i).padStart(64, "0"),
    movieTitle: "Example Movie",
    name: i % 2 ? "AMC Empire 25" : "Regal Union Square",
    date: today,
    time: String(10 + (i % 12)).padStart(2, "0") + ":00",
    displayTime: (i % 12 || 12) + ":00 PM",
    format: "IMAX",
    formats: ["IMAX"],
    amenities: "Reserved seating, Recliners",
    area: "Manhattan",
    miles: null,
    lat: 40.75,
    lon: -73.99,
    ...overrides,
  };
}
const brand = (s) => s.name.split(" ")[0];
function setup(
  catalog = [show(1), show(2), show(3, { movieTitle: "Other" })],
  saved = {},
) {
  const checked = [],
    asked = [];
  const tools = createTools({
    read: () => structuredClone({ ...filters, ...saved }),
    today,
    brand,
    async listings(draft) {
      asked.push(draft);
      return catalog;
    },
    async examine(engine, chosen) {
      checked.push(chosen.map((s) => s.id));
      return new Map(
        chosen.map((s) => {
          const map = room();
          return [s.id, { map, result: engine.evaluate(s, map) }];
        }),
      );
    },
  });
  return { tools, checked, asked };
}

test("find_showtimes covers every movie at once, then one movie's showtimes", async () => {
  const { tools } = setup();
  const every = await tools.tools.find_showtimes({ movie: "" });
  assert.match(every, /^All movies · Manhattan/);
  assert.match(every, /M1 · Example Movie\nM2 · Other/);
  assert.match(every, /s3 · T1 · M2 · /);
  const list = await tools.tools.find_showtimes({ movie: "example" });
  assert.match(list, /^Example Movie · Manhattan/);
  assert.match(list, /T1 · AMC Empire 25 · Manhattan · 40\.750,-73\.990/);
  assert.match(list, /s1 · T1 · .* · IMAX · Recliners/);
  // Other movies only get a mention at the end, never showtimes.
  assert.doesNotMatch(list.split("\nOther movies at")[0], /Other/);
  const one = await tools.tools.find_showtimes({ movie: "example", theater: "union" });
  assert.match(one, /Regal Union Square/);
  assert.doesNotMatch(one, /AMC Empire/);
});

test("find_showtimes pages long listings and validates dates", async () => {
  const many = Array.from({ length: 150 }, (_, i) => show(i));
  const { tools } = setup(many);
  const first = await tools.tools.find_showtimes({ movie: "Example Movie" });
  assert.match(first, /Showtimes 1–120 of 150/);
  assert.match(first, /More: offset 120/);
  const next = await tools.tools.find_showtimes({ movie: "Example Movie", offset: 120 });
  assert.match(next, /Showtimes 121–150 of 150/);
  assert.doesNotMatch(next, /More:/);
  const titles = await tools.tools.find_showtimes({ movie: "" });
  assert.match(titles, /150 showtimes fit\. Titles/);
  assert.match(titles, /Example Movie \(150: IMAX\)/);
  await assert.rejects(
    tools.tools.find_showtimes({ movie: "Example Movie", start: "2026-12-01" }),
  );
});

test("check_seats returns verified options, a row map and pickable IDs", async () => {
  const { tools, checked } = setup();
  await tools.tools.find_showtimes({ movie: "Example Movie" });
  // The aisle splits each row into blocks of five, so no three side-by-side
  // seats fit inside the center zone of this small room.
  const none = await tools.tools.check_seats({
    showtimes: ["s1"],
    party: 3,
    zone: "center",
  });
  assert.match(none, /No suggestion fits these seating rules/);
  const out = await tools.tools.check_seats({
    showtimes: ["s1", "s2"],
    party: 2,
    zone: "center",
    show_map: true,
  });
  assert.deepEqual(checked[1], [show(1).id, show(2).id]);
  assert.match(out, /60 seats, 2% unavailable \(59 open\)/);
  assert.match(out, /s1\.1: .* · Side by side · row . of 6 · /);
  const map = out.split("Rows, screen first")[1];
  assert.match(map, /C {2}ooooo xwooo · open C0–C4 left to center-left, C7–C9 .*right · middle C[45] view \d+/);
  const option = tools.option("s1.1");
  assert.equal(option.id, show(1).id);
  assert.equal(option.group.group.length, 2);
  assert.ok(option.group.group.every((s) => s.status === "A"));
});

test("check_seats accepts custom blocks and rejects bad requests", async () => {
  const { tools } = setup();
  await tools.tools.find_showtimes({ movie: "Example Movie" });
  const out = await tools.tools.check_seats({
    showtimes: ["s1"],
    party: 3,
    blocks: "2:center|1:anywhere",
  });
  assert.match(out, /s1\.1: .* \+ /);
  await assert.rejects(tools.tools.check_seats({ showtimes: ["s99"] }), /Unknown showtime/);
  await assert.rejects(
    tools.tools.check_seats({ showtimes: Array.from({ length: 13 }, (_, i) => "s" + i) }),
    /at most 12/,
  );
  await assert.rejects(
    tools.tools.check_seats({ showtimes: ["s1"], party: 3, blocks: "2:center" }),
  );
});

test("seat summaries and row maps describe the room", () => {
  const map = room();
  const lines = rowMap(map).split("\n");
  assert.equal(lines.length, 6);
  assert.match(lines[2], /^C  ooooo xwooo · open C0–C4 left to center-left, C7–C9 .*right · middle C[45] view \d+$/);
  const group = { group: [map.byId.get("D2"), map.byId.get("D3")], seat: 80, score: 75 };
  assert.match(describeOption(map, group), /D2 \+ D3 · Side by side · row D of 6 · left middle · view 80/);
});

test("a card keeps the same ID across messages", async () => {
  const { tools } = setup();
  await tools.tools.find_showtimes({ movie: "Example Movie" });
  await tools.tools.check_seats({ showtimes: ["s1"] });
  const { group } = tools.option("s1.1");
  const card = { ...show(1), ...group, picked: group };
  assert.equal(tools.label(card), "s1.1");
  tools.reset();
  assert.equal(tools.option("s1.1"), undefined);
});

test("the loop sends Claude's turns back unchanged and stops at show_results", async () => {
  const sent = [];
  const thinking = { type: "thinking", thinking: "", signature: "sig-1" };
  const replies = [
    {
      stop_reason: "tool_use",
      content: [
        thinking,
        { type: "tool_use", id: "t1", name: "find_showtimes", input: { movie: "x" } },
        { type: "tool_use", id: "t2", name: "check_seats", input: { showtimes: [] } },
      ],
    },
    {
      stop_reason: "tool_use",
      content: [
        {
          type: "tool_use",
          id: "t3",
          name: "show_results",
          input: { reply: "Row H at 7 PM is best.", picks: ["s1.1"] },
        },
      ],
    },
  ];
  const steps = [];
  const turn = await runTurn({
    opening: "hello",
    request: async (body) => {
      sent.push(structuredClone(body));
      return replies.shift();
    },
    tools: {
      find_showtimes: async () => "listing",
      check_seats: async () => {
        throw Error("Pass showtime IDs.");
      },
    },
    onStep: (name) => steps.push(name),
  });
  assert.deepEqual(turn, { reply: "Row H at 7 PM is best.", picks: ["s1.1"], searched: false });
  assert.equal(sent.length, 2);
  assert.deepEqual(steps, ["find_showtimes", "check_seats"]);
  const [, assistant, results] = sent[1].messages;
  assert.deepEqual(assistant.content[0], thinking);
  assert.deepEqual(results.content, [
    { type: "tool_result", tool_use_id: "t1", content: "listing" },
    { type: "tool_result", tool_use_id: "t2", content: "Pass showtime IDs.", is_error: true },
  ]);
});

test("plain text ends a turn and the step limit asks Claude to finish", async () => {
  const chat = await runTurn({
    opening: "hi",
    request: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "Hey!" }] }),
    tools: {},
  });
  assert.deepEqual(chat, { reply: "Hey!", picks: [], searched: false });
  const sent = [];
  const busy = await runTurn({
    opening: "go",
    steps: 3,
    request: async (body) => {
      sent.push(structuredClone(body));
      return {
        stop_reason: "tool_use",
        content: [{ type: "tool_use", id: "t" + sent.length, name: "check_seats", input: {} }],
      };
    },
    tools: { check_seats: async () => "ok" },
  });
  assert.equal(busy.exhausted, true);
  assert.equal(busy.searched, true);
  assert.equal(sent.length, 3);
  assert.doesNotMatch(sent[1].messages.at(-1).content[0].content, /Step limit/);
  assert.match(sent[2].messages.at(-1).content[0].content, /Step limit reached/);
});

test("the opening message separates context, chat and the request", () => {
  const text = opening({
    context: { today },
    history: [{ role: "user", text: "4 seats" }],
    text: "the second one",
  });
  assert.equal(
    text,
    '<context>\n{"today":"2026-12-18"}\n</context>\n<recent_chat>\nuser: 4 seats\n</recent_chat>\n<message>\nthe second one\n</message>',
  );
});

test("formats, times, dates and place come from the request, not the filters", async () => {
  const day = (n) => "2026-12-" + n;
  const dolby = { format: "Dolby Cinema", formats: ["Dolby Cinema"] };
  const catalog = [
    show(1, { date: day(19), time: "11:00", displayTime: "11:00 AM", ...dolby }),
    show(2, { date: day(19), time: "14:00", displayTime: "2:00 PM", ...dolby }),
    show(3, { date: day(20), time: "19:00", displayTime: "7:00 PM" }),
    show(4, { date: day(20), time: "15:00", displayTime: "3:00 PM", movieTitle: "Other", ...dolby }),
  ];
  // Leftover filters that contradict the request.
  const { tools, asked } = setup(catalog, {
    areas: ["Manhattan"],
    picks: ["IMAX"],
    brands: ["Regal"],
    earliest: "20:00",
    strictTime: true,
  });
  const out = await tools.tools.find_showtimes({
    movie: "",
    start: day(19),
    end: day(20),
    zip: "11746",
    radius: 20,
    areas: [],
    earliest: "12:00",
    latest: "",
    formats: ["Dolby Cinema"],
    theater: "",
    open_captions: "setting",
    offset: 0,
  });
  assert.match(out, /^All movies · 11746 within 25 mi · 2026-12-19 to 2026-12-20/);
  assert.match(out, /Showtimes 1–2 of 2/);
  assert.match(out, /2:00 PM · Dolby Cinema/);
  assert.match(out, /3:00 PM · Dolby Cinema/);
  assert.doesNotMatch(out, /11:00 AM|7:00 PM/);
  const [{ zip, radius, areas, start, end }] = asked;
  assert.deepEqual({ zip, radius, areas, start, end }, {
    zip: "11746", radius: "25", areas: [], start: day(19), end: day(20),
  });
  await assert.rejects(
    tools.tools.find_showtimes({ movie: "", earliest: "noon" }),
    /24-hour HH:MM/,
  );
});

test("an empty search says which requirement ruled showtimes out", async () => {
  const { tools } = setup();
  const out = await tools.tools.find_showtimes({ movie: "example", formats: ["Dolby Cinema"] });
  assert.match(out, /None of the 2 showtimes fit/);
  assert.match(out, /Would fit: 2 if you ignore format/);
  assert.match(out, /Formats listed here: .*IMAX/);
  await assert.rejects(
    tools.tools.find_showtimes({ movie: "missing film" }),
    /Playing in Manhattan, .*: Example Movie \(2: IMAX.*; Other \(1/,
  );
});

test("hidden open captions stay hidden unless the person asks for them", async () => {
  const catalog = [show(1, { openCaptions: true }), show(2)];
  const hidden = setup(catalog, { hideOpenCaptions: true });
  const out = await hidden.tools.tools.find_showtimes({ movie: "example", open_captions: "setting" });
  assert.match(out, /Showtimes 1–1 of 1/);
  assert.match(out, /1 open-caption showings left out/);
  const only = await hidden.tools.tools.find_showtimes({ movie: "example", open_captions: "only" });
  assert.match(only, /Showtimes 1–1 of 1/);
  assert.match(only, /Open captions/);
  const shown = setup(catalog, { hideOpenCaptions: false });
  assert.match(
    await shown.tools.tools.find_showtimes({ movie: "example", open_captions: "setting" }),
    /Showtimes 1–2 of 2/,
  );
});

test("one check can compare movies and ignores leftover seating filters", async () => {
  const { tools } = setup(undefined, { sides: true, skip: 99, zone: "custom", cells: [] });
  await tools.tools.find_showtimes({ movie: "" });
  const out = await tools.tools.check_seats({
    showtimes: ["s1", "s3"],
    party: 2,
    zone: "anywhere",
    layouts: [],
    blocks: "",
    skip_front_rows: 0,
    avoid_accessible: true,
    keep_open: [],
    show_map: false,
  });
  assert.match(out, /s1 · Example Movie · /);
  assert.match(out, /s3 · Other · /);
  assert.match(out, /s3\.1: /);
  assert.doesNotMatch(out, /No suggestion|Rows, screen/);
});

test("Claude can choose its own seats, and the app checks them", async () => {
  const { tools } = setup();
  await tools.tools.find_showtimes({ movie: "Example Movie" });
  assert.throws(() => tools.verify(["s1: D1, D2"]), /Check seats for s1/);
  await tools.tools.check_seats({ showtimes: ["s1"], party: 2 });
  tools.verify(["s1: d2, D1"]);
  const { id, group } = tools.option("s1: D2, D1");
  assert.equal(id, show(1).id);
  assert.deepEqual(group.group.map((s) => s.id), ["D1", "D2"]);
  assert.ok(group.seat > 0 && group.score > 0);
  const split = tools.option("s1: D1 + E1").group;
  assert.equal(split.kind, "blocks");
  assert.equal(split.blocks.length, 2);
  for (const [pick, why] of [
    ["s1: C5, C4", /C5 is taken/],
    ["s1: D4, D5", /aren’t all next to each other/],
    ["s1: D1, D3", /aren’t all next to each other/],
    ["s1: D1", /1 seats for a party of 2/],
    ["s1: D1, D1", /listed twice/],
    ["s1: C6, C7", /wheelchair or companion/],
    ["s1: Z9, Z8", /no seat Z9/],
    ["s9: D1, D2", /isn’t an option ID/],
  ]) {
    assert.throws(() => tools.verify([pick]), why, pick);
    assert.equal(tools.option(pick), undefined);
  }
  const map = room();
  assert.throws(() => chosenSeats(map, show(1), "D1, D2 + ", { party: 2 }), /each block/);
});

test("a bad pick goes back to Claude instead of onto the screen", async () => {
  const sent = [];
  const finish = (id, picks) => ({
    content: [{ type: "tool_use", id, name: "show_results", input: { reply: "Here.", picks } }],
  });
  const replies = [finish("t1", ["s1: C5, C4"]), finish("t2", ["s1: C3, C4"])];
  const turn = await runTurn({
    opening: "go",
    tools: {},
    request: async (body) => {
      sent.push(structuredClone(body));
      return replies.shift();
    },
    verify(picks) {
      if (picks[0].includes("C5")) throw Error("Seat C5 is taken.");
    },
  });
  assert.deepEqual(turn.picks, ["s1: C3, C4"]);
  const result = sent[1].messages.at(-1).content[0];
  assert.equal(result.tool_use_id, "t1");
  assert.equal(result.is_error, true);
  assert.match(result.content, /Not shown yet\. Seat C5 is taken\./);
});

test("repeating an identical lookup is refused instead of wasting a step", async () => {
  let calls = 0;
  const sent = [];
  await runTurn({
    opening: "go",
    steps: 3,
    request: async (body) => {
      sent.push(structuredClone(body));
      return {
        content: [{ type: "tool_use", id: "t" + sent.length, name: "find_showtimes", input: { movie: "x" } }],
      };
    },
    tools: { find_showtimes: async () => "listing " + ++calls },
  });
  assert.equal(calls, 1);
  assert.match(sent[2].messages.at(-1).content[0].content, /already made this exact call/);
});

test("filters reach Claude as short hints without empty settings", () => {
  assert.deepEqual(hints({ ...filters, movie: "Example Movie", crowd: "100", skip: "0" }), {
    movie: "Example Movie",
    location: "Manhattan",
    dates: today,
    party: 2,
    openCaptions: "hidden",
  });
  const busy = hints({ ...filters, areas: [], earliest: "18:00", zone: "custom", cells: [1], crowd: "60", hideOpenCaptions: false });
  assert.equal(busy.location, "10001 within 5 mi");
  assert.equal(busy.startTimes, "18:00 to any, preferred");
  assert.equal(busy.seatingArea, "painted by hand");
  assert.equal(busy.maxUnavailablePercent, 60);
  assert.equal(busy.openCaptions, "shown");
  assert.equal(busy.cells, undefined);
});

test("sides come from the room, even when seat numbers run right to left", () => {
  const seats = Array.from({ length: 10 }, (_, i) => ({
    id: "F" + (10 - i),
    row: 0,
    column: i,
    x: i * 12,
    y: 0,
    width: 10,
    height: 10,
    status: i === 0 || i === 1 || i === 9 ? "A" : "S",
    type: "regular",
  }));
  const line = rowMap(prepare(normalizeMap("map", { seats }, 1)));
  assert.match(line, /open F10–F9 left, F1 right/);
});

test("a movie that lacks the format points to the ones that have it", async () => {
  const iv = { format: "Infinity Vision", formats: ["Infinity Vision"] };
  const catalog = [show(1), show(2), show(3, { movieTitle: "Doomsday", ...iv }), show(4, { movieTitle: "Plain" })];
  assert.deepEqual(lineup(catalog).find((l) => l.startsWith("Doomsday")).match(/Infinity Vision/)?.[0], "Infinity Vision");
  const { tools } = setup(catalog);
  const none = await tools.tools.find_showtimes({ movie: "example", formats: ["Infinity Vision"] });
  assert.match(none, /Other movies that do fit .*: Doomsday \(1: Infinity Vision/);
  assert.doesNotMatch(none, /do fit.*Plain/);
  // Even a search that works mentions what else is on.
  const some = await tools.tools.find_showtimes({ movie: "example", formats: [] });
  assert.match(some, /Other movies at these places and times .*Doomsday \(1: Infinity Vision/);
});

test("notes appear as they are written, once each", async () => {
  const told = new Map();
  const note = "Dune isn’t in Infinity Vision, so I’m trying Doomsday.";
  const uses = [
    { type: "tool_use", id: "a", name: "find_showtimes", input: { note, movie: "Doomsday" } },
    { type: "tool_use", id: "b", name: "find_showtimes", input: { note, movie: "Other" } },
  ];
  const replies = [
    uses,
    // The same lookup again, with different words, is still a repeat.
    [{ ...uses[0], id: "c", input: { note: "Once more.", movie: "Doomsday" } }],
    [{ type: "text", text: "Checking one more place." }, { ...uses[0], id: "d", input: { movie: "X" } }],
    [{ type: "text", text: "Done." }],
  ];
  const partial = [];
  let calls = 0;
  const turn = await runTurn({
    opening: "go",
    tools: { find_showtimes: async () => "found " + ++calls },
    onNote(key, text) {
      partial.push(text);
      told.set(key, text);
    },
    async request(body, signal, onPart, onNote) {
      const content = replies.shift();
      content.forEach((b, i) => {
        if (b.type === "tool_use")
          for (const part of JSON.stringify(b.input).match(/.{1,9}/gs)) onNote(part, i);
      });
      return { content };
    },
  });
  assert.equal(turn.reply, "Done.");
  assert.equal(calls, 3);
  assert.ok(partial[0].length < note.length && note.startsWith(partial[0]));
  assert.deepEqual([...told], [
    ["0.0", note], ["0.1", ""], ["1.0", "Once more."], ["2.text", "Checking one more place."],
  ]);
});

test("versions of one movie are searched together", async () => {
  const names = ["Avengers: Doomsday (2026)", "Avengers: Doomsday RealD 3D Fan Event (2026)", "It (2017)", "It's A Wonderful Life"];
  const catalog = names.map((movieTitle, i) => show(i + 1, { movieTitle }));
  assert.deepEqual(titlesLike("Avengers: Doomsday", catalog), names.slice(0, 2));
  assert.deepEqual(titlesLike("avengers", catalog), names.slice(0, 2));
  assert.deepEqual(titlesLike("It", catalog), ["It (2017)"]);
  assert.deepEqual(titlesLike("Dune", catalog), []);
  const { tools } = setup(catalog);
  const out = await tools.tools.find_showtimes({ movie: "Avengers: Doomsday" });
  assert.match(out, /Showtimes 1–2 of 2/);
  assert.match(out, /M2 · Avengers: Doomsday RealD 3D Fan Event/);
});

test("the first page of a long list covers every day", async () => {
  const catalog = Array.from({ length: 300 }, (_, i) =>
    show(i, { date: "2026-12-" + (18 + Math.floor(i / 100)) }),
  );
  const { tools } = setup(catalog);
  const input = { movie: "example", start: "2026-12-18", end: "2026-12-20" };
  const ids = new Set();
  for (const offset of [0, 120, 240]) {
    const out = await tools.tools.find_showtimes({ ...input, offset });
    if (!offset)
      for (const day of ["Dec 18", "Dec 19", "Dec 20"]) assert.ok(out.includes(day), day);
    for (const [id] of out.matchAll(/^s\d+(?= · T)/gm)) ids.add(id);
  }
  assert.equal(ids.size, 300);
});

test("a version the person removed stays out until they ask for it", async () => {
  const [plain, fan] = ["Avengers: Doomsday (2026)", "Avengers: Doomsday RealD 3D Fan Event (2026)"];
  const { tools } = setup([show(1, { movieTitle: plain }), show(2, { movieTitle: fan }), show(3, { movieTitle: "Dune (2026)" })]);
  const search = (movie) => tools.tools.find_showtimes({ movie });
  await search("Avengers: Doomsday");
  await tools.tools.check_seats({ showtimes: ["s1", "s2"], party: 2, zone: "center" });
  const both = tools.brief();
  assert.deepEqual([...both.movies].sort(), [plain, fan].sort());
  await tools.refine({ ...both, movies: [plain] });
  assert.doesNotMatch(await search("Avengers: Doomsday"), /Fan Event.* · Manhattan|Showtimes 1–2/);
  // Asking for it by name, or Undo, brings it back.
  assert.match(await search("Avengers: Doomsday RealD 3D Fan Event"), /^Avengers: Doomsday RealD 3D Fan Event/);
  assert.match(await search("Avengers: Doomsday"), /Showtimes 1–2 of 2/);
  await tools.refine({ ...both, movies: [plain] });
  await tools.refine(both);
  assert.match(await search("Avengers: Doomsday"), /Showtimes 1–2 of 2/);
  // Swapping to another movie doesn't block the first one later.
  await tools.refine({ ...both, movies: ["Dune (2026)"] });
  assert.match(await search("Avengers: Doomsday"), /Showtimes 1–2 of 2/);
});

test("asking for every time keeps showtimes where the wanted seats are gone", async () => {
  const { tools } = setup();
  await tools.tools.find_showtimes({ movie: "Example Movie" });
  const ask = { showtimes: ["s1"], party: 3, zone: "center" };
  assert.match(await tools.tools.check_seats(ask), /No suggestion fits/);
  assert.equal(tools.brief().every, false);
  const out = await tools.tools.check_seats({ ...ask, every_showtime: true });
  assert.match(out, /Nothing fits these seating rules\. Closest open seats:\n {2}s1\.1: /);
  assert.equal(tools.brief().every, true);
  assert.equal(tools.option("s1.1").group.group.length, 3);
});

test("listings say when a movie ends and what area was searched", async () => {
  const late = { time: "21:45", displayTime: "9:45 PM", runtime: "2h 40m" };
  assert.equal(ends(show(1, late)), "ends about 12:45 AM");
  assert.equal(ends(show(1, { ...late, runtime: "45m" })), "ends about 10:50 PM");
  assert.equal(ends(show(1, { runtime: "" })), "");
  const { tools } = setup([show(1, late)]);
  const out = await tools.tools.find_showtimes({ movie: "Example Movie" });
  assert.match(out, /9:45 PM · ends about 12:45 AM/);
  assert.match(out, /covers only Manhattan/);
});

test("a movie listed before tickets go on sale is explained, not called missing", async () => {
  const catalog = [show(1)];
  catalog.soon = [show(2, { movieTitle: "Later Movie (2027)", date: "2027-01-16" })];
  const { tools } = setup(catalog);
  const out = await tools.tools.find_showtimes({ movie: "later movie" });
  assert.match(out, /1 showtimes are listed, from 2027-01-16 to 2027-01-16, but tickets aren’t on sale yet/);
  assert.match(await tools.tools.find_showtimes({ movie: "example" }), /Showtimes 1–1 of 1/);
});

test("a format the person rules out leaves the whole search", async () => {
  const { tools } = setup([show(1), show(2, { format: "3D", formats: ["IMAX", "3D"] })]);
  const out = await tools.tools.find_showtimes({ movie: "Example Movie", exclude_formats: ["3D"] });
  assert.match(out, /Showtimes 1–1 of 1/);
  await tools.tools.check_seats({ showtimes: ["s1"], party: 2 });
  assert.deepEqual(tools.brief().without, ["3D"]);
  const engine = await tools.refine(tools.brief(), new AbortController().signal);
  assert.equal(engine.candidates.length, 1);
});

test("a seat type narrows the formats instead of widening them", async () => {
  const seats = "Reserved seating, Reclining seats";
  const { tools } = setup([
    show(1, { format: "IMAX", formats: ["IMAX"], amenities: seats }),
    show(2, { format: "IMAX", formats: ["IMAX"], amenities: "Reserved seating" }),
    show(3, { format: "Standard", formats: ["Standard"], amenities: seats }),
  ]);
  const find = (formats) => tools.tools.find_showtimes({ movie: "Example Movie", formats });
  assert.match(await find(["IMAX", "Recliners"]), /Showtimes 1–1 of 1/);
  assert.match(await find(["Recliners"]), /of 2/);
});
