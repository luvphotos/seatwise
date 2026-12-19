import test from "node:test";
import assert from "node:assert/strict";
import { dates, formats, listings, miles, reachable, isLong, openEnd } from "../web/listings.mjs";
import { normalizeMap, loadMaps } from "../web/live-map.mjs";

test("dates cover leap days, and a long search has no last date", () => {
  assert.deepEqual(dates("2028-02-28", "2028-03-01"), [
    "2028-02-28",
    "2028-02-29",
    "2028-03-01",
  ]);
  assert.throws(() => dates("2026-12-17", "2026-12-16"));
  assert.equal(dates("2026-12-01", "2028-12-01").length, 732);
  // Two weeks day by day, then only the dates theaters list.
  const far = dates("2026-12-01", openEnd, ["2026-11-30", "2026-12-02", "2027-06-09", "2029-01-01"]);
  assert.equal(far.length, 16);
  assert.deepEqual(far.slice(-3), ["2026-12-14", "2027-06-09", "2029-01-01"]);
  assert.equal(dates("2026-12-01", "2027-07-01", ["2027-06-09", "2029-01-01"]).at(-1), "2027-06-09");
  assert.equal(isLong("2026-12-01", "2026-12-14"), false);
  assert.equal(isLong("2026-12-01", "2026-12-15"), true);
});
test("WGS84 distance matches a degree on the equator and handles identical points", () => {
  assert.ok(
    Math.abs(miles(0, 0, { latitude: 0, longitude: 1 }) - 69.170725) < 0.00001,
  );
  assert.equal(miles(40, -73, { latitude: 40, longitude: -73 }), 0);
});
test("showings retain simultaneous certification, screen and projection labels", () => {
  assert.deepEqual(
    formats(
      "Premium Format",
      ["Dolby Cinema at AMC", "Laser at AMC"],
      [{ filterName: "Infinity Vision" }],
    ),
    ["Infinity Vision", "Dolby Cinema", "Laser projection"],
  );
  assert.deepEqual(formats("IMAX® 70MM Film", [], [{ filterName: "IMAX" }]), [
    "IMAX 70mm",
  ]);
});
test("only nearby reserved screenings survive, combining formats and excluding unsafe ticket links", () => {
  const date = "2026-12-17",
    geo = { latitude: 40, longitude: -73 };
  const id = "v2-" + "a".repeat(64);
  const show = {
    type: "available",
    showtimeHashCode: id,
    ticketingDate: date + "+16:05",
    ticketingJumpPageURL: "https://tickets.fandango.com.example/",
  };
  const group = {
    amenityString: "Reserved seating",
    amenities: [{ name: "Reserved seating" }],
    showtimes: [
      show,
      { ...show, expired: true, showtimeHashCode: "v2-" + "b".repeat(64) },
    ],
  };
  const movie = {
    title: "Example",
    runtime: 120,
    variants: ["Infinity Vision", "Dolby Cinema"].map((filmFormatHeader) => ({
      filmFormatHeader,
      amenityGroups: [group],
    })),
  };
  const t = { name: "Theater", geo, movies: [movie] };
  const result = listings({ theaters: [{}, t] }, geo, 5, date);
  assert.equal(result.length, 1);
  assert.equal(result[0].displayTime, "4:05 PM");
  assert.equal(result[0].ticketUrl, "");
  assert.deepEqual(result[0].formats, ["Infinity Vision", "Dolby Cinema"]);
  assert.equal(listings({ theaters: [t] }, geo, 5, "2026-12-18").length, 0);
  assert.equal(listings({ theaters: [t] }, geo, 5, date, "restricted").length, 0);
  assert.equal(
    listings({ theaters: [t] }, { ...geo, latitude: 41 }, 5, date).length,
    0,
  );
  group.amenities = [];
  assert.equal(listings({ theaters: [t] }, geo, 5, date).length, 0);
});
test("live maps preserve aisle gaps, occupancy and drawing coordinates", () => {
  const seats = Array.from({ length: 5 }, (_, i) => ({
    id: "A" + i,
    status: i === 3 ? "R" : "A",
    row: 1,
    column: i,
    width: 5,
    height: 5,
    x: i * 5,
    y: 3,
  }));
  // Most seats are linked, and nothing links A1 to A2.
  seats[0].rightNeighbor = "A1";
  seats[1].leftNeighbor = "A0";
  seats[3].rightNeighbor = "A4";
  seats[4].leftNeighbor = "A3";
  const m = normalizeMap(
    "one",
    {
      seats,
      backgroundSvg: "<svg/>",
      backgroundWidth: 100,
      backgroundHeight: 60,
      mapOffsetX: 8,
      mapOffsetY: 12,
      auditoriumId: 5,
    },
    100,
  );
  assert.deepEqual(m.runs, [["A0", "A1"], ["A2"], ["A4"]]);
  assert.equal(m.layout.seats[0].x, 8);
  assert.equal(m.layout.seats[0].y, 15);
  assert.equal(m.layout.seats[3].status, "R");
  assert.equal(m.room, 5);
  assert.equal(normalizeMap("empty", { seats: [] }, 100).unavailable, true);
});
test("the browser fills six slots, shows quick maps immediately and isolates a failed map", async (t) => {
  let active = 0,
    peak = 0,
    release;
  const slow = new Promise((resolve) => {
    release = resolve;
  });
  t.mock.method(globalThis, "fetch", async (url) => {
    active++;
    peak = Math.max(active, peak);
    await Promise.resolve();
    if (url.includes("id=slow")) await slow;
    active--;
    return url.includes("id=fail")
      ? new Response(null, { status: 502 })
      : Response.json({ seats: [] });
  });
  const seen = [];
  await loadMaps(
    ["slow", "quick", "fail", "a", "b", "c", "d", "e"],
    false,
    new AbortController().signal,
    (m) => {
      seen.push(m);
      if (m.id === "e") release();
    },
  );
  assert.equal(peak, 6);
  assert.equal(seen.at(-1).id, "slow");
  assert.equal(seen.filter((m) => m.failed).length, 1);
});
test("single-digit morning hours sort before afternoon showings and honor time filters", () => {
  const date = "2026-12-18",
    geo = { latitude: 40, longitude: -73 };
  const screening = {
    type: "available",
    ticketingDate: date + "+9:05",
    showtimeHashCode: "v2-" + "a".repeat(64),
  };
  const variants = [
    {
      filmFormatHeader: "Standard",
      amenityGroups: [
        { amenities: [{ name: "Reserved seating" }], showtimes: [screening] },
      ],
    },
  ];
  const [show] = listings(
    { theaters: [{ geo, movies: [{ title: "Test", variants }] }] },
    geo,
    5,
    date,
  );
  assert.equal(show.time, "09:05");
  assert.equal(show.displayTime, "9:05 AM");
});

test("a radius doesn't jump Long Island Sound", () => {
  const at = (name, zip) => ({ name, fullAddress: "1 Main St, Town, ST " + zip });
  const all = [at("Huntington", "11731"), at("Stamford", "06901"), at("Queens", "11375"), { name: "No address" }];
  const names = (zip) => reachable(zip, all).map((t) => t.name);
  assert.deepEqual(names("11743"), ["Huntington", "Queens", "No address"]);
  assert.deepEqual(names("06901"), ["Stamford", "Queens", "No address"]);
  assert.equal(names("10001").length, 4);
});
