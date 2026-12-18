import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  areaQueries,
  areaLabel,
  areaNames,
  boroughs,
  locateArea,
  officialNames,
} from "../web/areas.mjs";
import { areaSearch } from "../web/area-search.mjs";
const boundaries = JSON.parse(
  readFileSync(new URL("../web/ny-areas.geojson", import.meta.url)),
);
const ny = [
  ["Manhattan", 40.758, -73.9855],
  ["Brooklyn", 40.687, -73.977],
  ["Queens", 40.758, -73.83],
  ["Bronx", 40.828, -73.926],
  ["Staten Island", 40.58, -74.16],
  ["Nassau", 40.735, -73.61],
  ["Suffolk", 40.765, -73.02],
  ["Erie", 42.886, -78.878],
  ["Albany", 42.652, -73.756],
];
test("each NY area appears once, with the city's five boroughs named separately", () => {
  assert.equal(areaNames.length, 62);
  assert.deepEqual(
    areaNames.map((n) => officialNames.get(n) ?? n).sort(),
    boundaries.features.map((f) => f.properties.BASENAME).sort(),
  );
  assert.deepEqual(
    boroughs,
    ny.slice(0, 5).map(([n]) => n),
  );
  assert.equal(areaQueries(boroughs).length, 1);
  assert.equal(areaLabel(boroughs), "All 5 boroughs");
  assert.equal(
    areaQueries(["Brooklyn", "Queens", "Nassau", "Suffolk"]).length,
    3,
  );
});
test("a single borough excludes nearby boroughs and cross-state theaters", () => {
  const all = locateArea(areaNames, boundaries),
    one = locateArea(["Brooklyn"], boundaries);
  for (const [name, latitude, longitude] of ny) {
    const point = { latitude, longitude };
    assert.equal(all(point), name);
    assert.equal(one(point), name === "Brooklyn" ? name : undefined);
  }
  assert.equal(all({ latitude: 40.72, longitude: -74.05 }), undefined);
  assert.equal(all(undefined), undefined);
});
test("mixed areas return each matching showtime once, even when hubs overlap", async () => {
  const date = "2026-12-17";
  const theaters = ny.map(([name, latitude, longitude], i) => ({
    name,
    state: "NY",
    geo: { latitude, longitude },
    movies: [
      {
        title: "Example",
        variants: [
          {
            amenityGroups: [
              {
                amenities: [{ name: "Reserved seating" }],
                showtimes: [
                  {
                    showtimeHashCode: "v2-" + String(i).repeat(64),
                    type: "available",
                    ticketingDate: date + "+19:00",
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  }));
  const paths = [];
  const r = await areaSearch(
    ["Brooklyn", "Queens", "Nassau"],
    [date],
    false,
    Promise.resolve(boundaries),
    async (path) => {
      paths.push(path);
      return { theaters };
    },
  );
  assert.equal(paths.length, 2);
  assert.deepEqual(
    r.shows.map((s) => s.area),
    ["Brooklyn", "Queens", "Nassau"],
  );
  assert.ok(r.shows.every((s) => s.miles === null));
});
test("local searches use the same boundaries on every day, with no radius fallback", async () => {
  const days = ["2026-12-17", "2026-12-18"];
  const get = async (path) => {
    const date = new URLSearchParams(path.split("?")[1]).get("start");
    return {
      shows: ny.map(([name, latitude, longitude]) => ({
        id: date + name,
        name,
        latitude,
        longitude,
      })),
    };
  };
  const r = await areaSearch(
    ["Queens", "Bronx"],
    days,
    true,
    Promise.resolve(boundaries),
    get,
  );
  assert.deepEqual(
    r.shows.map((s) => s.area),
    ["Queens", "Bronx", "Queens", "Bronx"],
  );
  const empty = await areaSearch(
    ["Hamilton"],
    days,
    true,
    Promise.resolve(boundaries),
    get,
  );
  assert.deepEqual(empty.shows, []);
});
