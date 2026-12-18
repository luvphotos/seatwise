import test from "node:test";
import assert from "node:assert/strict";
import { searchHash, sharedSearch } from "../web/share.mjs";
const date = "2026-12-19";
const search = {
  movie: "A & B: Part 2 (2026)",
  start: date,
  end: "2026-12-20",
  preferredDate: date,
  earliest: "12:00",
  latest: "22:45",
  strictTime: true,
  areas: ["Queens", "Nassau"],
  zip: "11735",
  radius: "25",
  party: 4,
  zone: "custom",
  cells: Array.from({ length: 192 }, (_, i) => i % 4),
  brands: ["AMC", "B&B"],
  theaters: ["Cinema #1 + 2"],
  picks: ["Dolby Cinema", "IMAX"],
  excluded: ["3D"],
  preferredFormats: ["IMAX"],
  advanced: {
    access: false,
    front: true,
    behind: false,
    heated: false,
    sides: true,
    skip: "3",
    minRoom: "44",
    minSeat: "65",
    w0: "0",
    w4: "55",
    crowd: "80",
    recline: "prefer",
  },
  flex: { aligned: true, diagonal: true, rows: 2, spaces: 1, minBlock: 2 },
};
test("area search shares applied criteria without the unused ZIP or private state", () => {
  const link = new URL(
    "https://movieseats.app/" +
      searchHash(
        {
          ...search,
          bookmarks: ["private"],
          history: "private",
          lastAreas: ["Suffolk"],
        },
        "seat",
      ),
  );
  assert.doesNotMatch(link.href, /11735|private|Suffolk/);
  const s = sharedSearch(link.hash, date);
  for (const key of [
    "movie",
    "start",
    "end",
    "preferredDate",
    "earliest",
    "latest",
    "strictTime",
    "party",
    "areas",
    "brands",
    "theaters",
    "picks",
    "excluded",
    "preferredFormats",
    "cells",
    "zone",
  ])
    assert.deepEqual(s[key], search[key]);
  for (const key of ["advanced", "flex"])
    for (const [k, v] of Object.entries(search[key]))
      assert.equal(s[key][k], v);
  assert.equal(s.sort, "seat");
});
test("ZIP, radius and remaining days survive a shared weekend", () => {
  const hash = searchHash({ ...search, areas: [], zone: "center" });
  const s = sharedSearch(hash, "2026-12-20");
  assert.equal(s.start, "2026-12-20");
  assert.equal(s.preferredDate, "");
  assert.equal(s.zip, "11735");
  assert.equal(s.radius, "25");
  assert.equal(s.cells, undefined);
  assert.throws(() => sharedSearch(hash, "2026-12-21"), /passed/);
});
test("invalid links cannot silently change search criteria", () => {
  const hash = searchHash(search);
  assert.equal(sharedSearch("", date), null);
  for (const bad of [
    "#search=",
    hash.replace("Queens", "Unknown"),
    hash.replace("party=4", "party=99"),
    hash.replace("cells=", "cells=xx"),
    hash.replace("aligned", "__proto__"),
  ])
    assert.throws(() => sharedSearch(bad, date));
});
