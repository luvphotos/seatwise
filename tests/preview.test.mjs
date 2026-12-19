import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { previewQuery, searchHash, sharedSearch } from "../web/share.mjs";
import "../worker/build-preview.mjs";

const { outputFiles } = await build({
  entryPoints: ["worker/preview.ts"],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  target: "node22",
  loader: { ".bin": "binary" },
});
const { previewInfo, shareResponse } = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);
const s = {
  movie: "Avengers: Doomsday (2026)",
  start: "2026-12-19",
  end: "2026-12-20",
  party: 2,
  zone: "center",
  areas: ["Nassau", "Queens"],
  zip: "11735",
  radius: "25",
  brands: ["AMC"],
  theaters: ["Private choice"],
  advanced: { access: true },
};
const url = new URL(
  "https://movieseats.app/?" + previewQuery(s) + searchHash(s),
);
test("public preview summarizes the search while retaining private criteria in the fragment", () => {
  const p = previewInfo(url);
  assert.equal(p.title, "Avengers: Doomsday · 2 seats");
  assert.equal(
    p.summary,
    "Sat, Dec 19 – Sun, Dec 20 · Nassau, Queens · Center",
  );
  assert.doesNotMatch(url.search, /11735|AMC|Private/);
  assert.deepEqual(sharedSearch(url.hash, s.start).theaters, s.theaters);
  assert.doesNotMatch(previewQuery({ ...s, areas: [] }), /11735|Nassau|Queens/);
});
test("ordinary links, invalid dates and markup never produce a search card", () => {
  assert.equal(previewInfo(new URL(url.origin)), undefined);
  for (const [key, val] of [
    ["day", "2026-02-31"],
    ["seats", "13"],
    ["film", "<script>"],
    ["film", ""],
  ]) {
    const invalid = new URL(url);
    invalid.searchParams.set(key, val);
    assert.equal(previewInfo(invalid), undefined);
  }
});
test("the image endpoint returns a 1200 × 630 PNG and reflects the party size", async (t) => {
  const cache = { match: async () => undefined, put: async () => {} };
  const original = globalThis.caches;
  globalThis.caches = { default: cache };
  t.after(() => {
    if (original) globalThis.caches = original;
    else delete globalThis.caches;
  });
  const image = async (seats) => {
    const req = new Request(
      url.origin + "/search-card.png?" + previewQuery({ ...s, party: seats }),
    );
    const result = await shareResponse(req, {}, { waitUntil() {} });
    assert.equal(result.headers.get("Content-Type"), "image/png");
    const bytes = Buffer.from(await result.arrayBuffer());
    assert.equal(bytes.subarray(1, 4).toString(), "PNG");
    assert.equal(bytes.readUInt32BE(16), 1200);
    assert.equal(bytes.readUInt32BE(20), 630);
    return bytes;
  };
  assert.notDeepEqual(await image(1), await image(4));
});

import {
  venueQuery,
  sharedVenue,
  isSharedShowing,
} from "../web/venue-share.mjs";
const showing = {
  name: "Cinema #2 & Co.",
  address: "123 Main St, New York, NY 10023",
  id: "v2-" + "a".repeat(64),
  date: "2026-12-19",
  displayTime: "8:45 PM",
  movieTitle: "A & B (2026)",
  ticketUrl: "https://example.org/private",
  zip: "90210",
};
test("venue links keep the theater date and separate it from a single showing", () => {
  const theater = venueQuery(showing, showing.date);
  const q = venueQuery(showing, showing.date, showing);
  assert.doesNotMatch(q, /90210|private|ticketUrl/);
  assert.equal(sharedVenue(q).zip, "10023");
  assert.equal(sharedVenue(theater).show, null);
  assert.equal(
    previewInfo(new URL(url.origin + "/?" + theater)).title,
    "Cinema #2 & Co. · Showtimes",
  );
  const info = previewInfo(new URL(url.origin + "/?" + q));
  assert.equal(info.title, "A & B · 8:45 PM");
  assert.match(info.summary, /Dec 19 · 8:45 PM · Cinema #2 & Co\./);
  assert.equal(isSharedShowing(sharedVenue(q), showing), true);
  for (const k of [
    "id",
    "displayTime",
    "name",
    "address",
    "movieTitle",
    "date",
  ])
    assert.equal(
      isSharedShowing(sharedVenue(q), { ...showing, [k]: "different" }),
      false,
    );
});
test("broken showtime links never match another screening", () => {
  for (const [key, value] of [
    ["day", "2026-02-31"],
    ["at", "15:99 PM"],
    ["film", "<script>"],
    ["show", ""],
    ["address", ""],
  ]) {
    const params = new URLSearchParams(
      venueQuery(showing, showing.date, showing),
    );
    params.set(key, value);
    assert.equal(sharedVenue(params), null);
    assert.equal(previewInfo(new URL(url.origin + "/?" + params)), undefined);
  }
});
