import test from "node:test";
import assert from "node:assert/strict";
import {
  arrange,
  blocks,
  boundaries,
  plan,
  investigator,
} from "../web/seat-agent.mjs";
import { normalizeMap } from "../web/live-map.mjs";
import { prepare, centerCell } from "../web/ranking.mjs?v=5";

const today = "2026-12-18";
const base = {
  movie: "Example",
  party: 2,
  brands: [],
  theaters: [],
  areas: ["Manhattan"],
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
  minBlock: 1,
  minSeat: 0,
  minRoom: 0,
  crowd: 100,
  zone: "anywhere",
  radius: 5,
  access: true,
  skip: 0,
};
function room() {
  const seats = Array.from({ length: 60 }, (_, i) => ({
    id: "s" + i,
    row: Math.floor(i / 10),
    column: i % 10,
    x: (i % 10) * 12,
    y: Math.floor(i / 10) * 12,
    width: 10,
    height: 10,
    status: i === 25 ? "S" : "A",
    type: i === 26 ? "wheelchair" : "regular",
  }));
  return prepare(normalizeMap("map", { seats }, 1));
}
test("two adjacent center seats and three separate seats are distinct and available", () => {
  const map = room();
  const result = arrange(
    map,
    blocks("2:center|1:anywhere|1:anywhere|1:anywhere", 5),
    base,
  );
  assert.equal(new Set(result.seats).size, 5);
  assert.ok(result.seats.every((s) => s.status === "A" && !s.accessible));
  const [a, b] = result.groups[0];
  assert.ok(centerCell(a.cell) && centerCell(b.cell));
  assert.equal(a.row, b.row);
  assert.equal(b.column - a.column, 1);
});
test("relative groups use row position and horizontal alignment", () => {
  const {
    groups: [pair, other],
  } = arrange(room(), blocks("2:center|1:behind", 3), base);
  assert.equal(other[0].index, pair[0].index + 1);
  assert.ok(pair.some((s) => s.x === other[0].x));
  assert.equal(
    arrange(room(), blocks("1:front-right|1:behind", 2), { ...base, skip: 5 }),
    undefined,
  );
});
test("reject impossible totals, unknown landmarks and missing coordinates", () => {
  assert.throws(() => blocks("2:center|2:anywhere", 5));
  assert.throws(() => boundaries("south:unknown"));
  const [south, near] = boundaries("south:ccny|within:timesSquare:1");
  assert.equal(south.test({}), false);
  assert.equal(south.test({ lat: 40.83, lon: -73.95 }), false);
  assert.ok(near.test({ lat: 40.758, lon: -73.985 }));
});
test("a chat investigation keeps the original settings and restricts the theater set", () => {
  const initial = structuredClone(base);
  const draft = plan(
    initial,
    [
      { field: "party", value: "5" },
      { field: "blocks", value: "2:center|3:anywhere" },
      { field: "bounds", value: "south:ccny" },
      { field: "brands", value: "AMC" },
    ],
    today,
  );
  const shows = ["AMC A", "Regal B", "AMC C"].map((name, i) => ({
    id: String(i),
    name,
    lat: i === 2 ? 40.85 : 40.75,
    lon: -73.98,
    movieTitle: "Example",
    date: today,
    time: "18:00",
    formats: ["Standard"],
  }));
  const tool = investigator(draft, shows, (s) => s.name.split(" ")[0]);
  assert.deepEqual(
    tool.candidates.map((s) => s.name),
    ["AMC A"],
  );
  assert.equal(tool.evaluate(shows[0], room()).group.length, 5);
  assert.deepEqual(initial, base);
  assert.equal(plan(draft, [{ field: "party", value: "2" }], today).blocks, "");
});

test("switching to Manhattan tolerates redundant empty ZIP fields without changing ZIP defaults", () => {
  const next = plan(
    { ...base, areas: [], zip: "10001" },
    [
      { field: "areas", value: "Manhattan" },
      { field: "bounds", value: "south:ccny|prefer:timesSquare" },
      { field: "zip", value: "" },
      { field: "radius", value: "" },
      { field: "party", value: "5" },
      { field: "blocks", value: "2:center|1:anywhere|1:anywhere|1:anywhere" },
    ],
    today,
  );
  assert.deepEqual(next.areas, ["Manhattan"]);
  assert.equal(next.zip, "10001");
  assert.equal(next.radius, 5);
  assert.equal(next.party, 5);
});

test("Queens through Dix Hills scopes the cutoff to Suffolk and respects noon and the center pair", () => {
  const draft = plan(
    base,
    Object.entries({
      areas: "Queens|Nassau|Suffolk",
      bounds: "west:dixHills@Suffolk",
      earliest: "12:00",
      strictTime: "true",
      blocks: "2:center-back",
      objective: "quality",
      start: "2026-12-19",
      end: "2026-12-20",
    }).map(([field, value]) => ({ field, value })),
    today,
  );
  const shows = [
    ["Queens", -73.8],
    ["Nassau", -73.5],
    ["Suffolk", -73.4],
    ["Suffolk", -73.3374587],
    ["Suffolk", -73.3],
    ["Suffolk", undefined],
    ["Nassau", -73.6, "11:59"],
  ].map(([area, lon, time = "12:00"], i) => ({
    name: "Cinema " + i,
    area,
    lat: 40.79,
    lon,
    time,
    movieTitle: base.movie,
    formats: ["Standard"],
    date: draft.start,
  }));
  const tool = investigator(draft, shows, () => "Other");
  assert.deepEqual(tool.candidates, shows.slice(0, 4));
  const result = tool.evaluate(shows[0], room());
  assert.equal(result.group.length, 2);
  assert.ok(
    result.group.every(
      (s) => s.depth >= 1 / 3 && Math.abs(s.offset - 0.5) <= 0.25,
    ),
  );
  assert.equal(result.group[1].column - result.group[0].column, 1);
  assert.equal(
    boundaries(draft.bounds)[0].test({
      area: "Nassau",
      lon: -73.25,
      lat: 40.8,
    }),
    true,
  );
  assert.throws(() =>
    plan(base, [{ field: "bounds", value: draft.bounds }], today),
  );
});
test("center-back rejects front and side seats but accepts a central last row pair", () => {
  const map = room();
  const parts = blocks("2:center-back", 2);
  const only = (indices) => ({ ...map, runs: [indices.map((i) => "s" + i)] });
  assert.equal(arrange(only([4, 5]), parts, base), undefined);
  assert.equal(arrange(only([50, 51]), parts, base), undefined);
  assert.ok(arrange(only([54, 55]), parts, base));
});

test("best-view sampling covers each area and day before repeats", () => {
  const catalog = ["2026-12-19", "2026-12-20"].flatMap((date) =>
    ["Queens", "Nassau", "Suffolk"].flatMap((area) =>
      ["13:00", "15:00"].map((time) => ({
        movieTitle: base.movie,
        formats: ["Standard"],
        date,
        area,
        time,
        name: "Cinema",
      })),
    ),
  );
  const tool = investigator(
    {
      ...base,
      objective: "quality",
      areas: ["Queens", "Nassau", "Suffolk"],
      start: "2026-12-19",
      end: "2026-12-20",
    },
    catalog,
    () => "Other",
  );
  assert.equal(
    new Set(tool.candidates.slice(0, 6).map((s) => s.area + s.date)).size,
    6,
  );
});
