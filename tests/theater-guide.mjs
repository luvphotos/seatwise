import test from "node:test";
import assert from "node:assert/strict";
import { buildDirectory, guideRows, venueSlug } from "../web/theater-guide.mjs";
import { venueRecords } from "../web/venue-records.mjs";

const lincoln = {
  name: "AMC Lincoln Square 13",
  id: "AABQI",
  address: "1998 Broadway",
  miles: 2,
};
const basic = { name: "Cinema", address: "Main St", miles: 1 };
test("nearest venues include locations without maps, and repeated listings merge", () => {
  const directory = buildDirectory({
    venues: [lincoln, basic, lincoln],
    shows: [
      {
        ...lincoln,
        id: "a",
        movieTitle: "Film",
        formats: ["IMAX 70mm"],
        amenities: "Recliners",
      },
    ],
  });
  assert.deepEqual(
    directory.map((v) => v.name),
    ["Cinema", lincoln.name],
  );
  assert.equal(directory[0].rooms.length, 0);
  assert.equal(directory[0].shows.length, 0);
  assert.equal(directory[1].area, "Manhattan");
  assert.equal(directory[1].rooms.length, 13);
  assert.ok(directory[1].formats.includes("Recliners"));
  assert.ok(directory[1].formats.includes("IMAX 70mm"));
  assert.ok(!directory[1].formats.includes("IMAX"));
  const rows = guideRows(directory[1].rooms[0]);
  assert.equal(rows.length, 13);
  assert.deepEqual(
    rows.filter((r) => r.score === 100).map((r) => r.label),
    ["J", "K", "L"],
  );
});
test("Long Island venue aliases use documented screens without invented row scores", () => {
  for (const [name, id, area] of [
    ["AMC Loews Stony Brook 17", "AALAT", "Suffolk"],
    ["Regal Westbury IMAX & RPX", "AAODG", "Nassau"],
  ]) {
    const [v] = buildDirectory({ venues: [{ name, id }] });
    assert.equal(v.area, area);
    assert.equal(v.rooms[0].format, "IMAX");
    assert.deepEqual(guideRows(v.rooms[0]), []);
  }
});
test("area search and ZIP search resolve the same theater slug, while addresses distinguish duplicate names", () => {
  assert.equal(venueSlug("Main St. ", "NY"), venueSlug("Main St", "NY"));
  assert.notEqual(venueSlug("Cinema", "City A"), venueSlug("Cinema", "City B"));
});
test("only open venues within radius, with safe links and no private data", () => {
  const place = { latitude: 40, longitude: -73 };
  const t = {
    name: "Outside NY",
    geo: place,
    theaterPageUrl: "https://example.org",
    amenities: [{ name: "Listening Devices" }],
    movies: [{ private: true }],
  };
  const records = venueRecords(
    [
      t,
      { ...t, geo: { ...place, latitude: 42 } },
      { ...t, isOpen: false },
      { ...t, isTemporarilyClosed: true },
    ],
    place,
    10,
  );
  assert.equal(records.length, 1);
  assert.equal(records[0].url, "");
  assert.deepEqual(records[0].amenities, ["Listening Devices"]);
  assert.equal(records[0].movies, undefined);
});

test("showtime-only profiles work without provider venue metadata", () => {
  const [profile] = buildDirectory({
    shows: [
      { ...basic, movieTitle: "Movie", id: "show", amenities: "Recliners" },
    ],
  });
  assert.deepEqual(profile.amenities, []);
  assert.deepEqual(profile.formats, ["Recliners"]);
  assert.equal(profile.films.length, 1);
});
