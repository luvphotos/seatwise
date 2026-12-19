import test from "node:test";
import assert from "node:assert/strict";
import { revise, validateListing } from "../web/quick-search.mjs";
const today = "2026-12-17";
const base = {
  movie: "Doomsday",
  party: 2,
  zone: "center",
  brands: [],
  theaters: [],
  areas: ["Queens"],
  layouts: [],
  minBlock: 1,
  start: today,
  end: today,
  preferredDate: "",
  earliest: "",
  latest: "",
  strictTime: false,
  picks: ["IMAX"],
  excluded: ["3D"],
  preferredFormats: [],
};
const change = (values, settings = base) =>
  revise(
    settings,
    Object.entries(values).map(([field, value]) => ({ field, value })),
    today,
  );
test("a follow-up preserves unrelated settings, including across a year boundary", () => {
  const first = change({
    start: "2026-12-24",
    end: "2027-01-01",
    party: "5",
    earliest: "14:00",
    strictTime: "true",
    layouts: "aligned|diagonal",
    picks: "",
    preferredFormats: "Dolby Cinema",
  });
  const second = change({ zone: "nearby" }, first);
  assert.deepEqual(second, { ...first, zone: "nearby" });
  assert.deepEqual(second.excluded, ["3D"]);
  assert.deepEqual(second.picks, []);
  assert.deepEqual(second.preferredFormats, ["Dolby Cinema"]);
  assert.equal(second.party, 5);
});
test("invalid or conflicting patches fail without mutating filters", () => {
  for (const values of [
    { party: "13" },
    { start: "2027-02-29" },
    { earliest: "25:00" },
    { end: "2027-06-03" },
    { zip: "10001", areas: "Queens" },
    { layouts: "arbitrary" },
    { constructor: "yes" },
    { picks: "3D", excluded: "3D" },
  ])
    assert.throws(() => change(values));
  assert.equal(base.party, 2);
  assert.deepEqual(change({ excluded: "IMAX|3D" }).picks, []);
  assert.deepEqual(change({ zip: "10001" }).areas, []);
});
test("a query must resolve to one real title, theater and supported requirements", () => {
  const catalog = [
    {
      movieTitle: "Avengers: Doomsday (2026)",
      format: "IMAX",
      name: "AMC Empire 25",
    },
  ];
  const validate = (filters) => validateListing(filters, catalog, () => "AMC");
  assert.equal(validate(base).movie, catalog[0].movieTitle);
  assert.throws(() => validate(change({ picks: "Dolby Cinema" })));
  assert.throws(() => validate(change({ theaters: "Unknown" })));
  catalog.push({ ...catalog[0], movieTitle: "Doomsday Returns" });
  assert.throws(() => validate(base), /Which one/);
});
test("time bounds remain binding unless explicitly marked as a preference", () => {
  const hard = change({ earliest: "14:00" });
  assert.equal(hard.strictTime, true);
  assert.equal(change({ party: "3" }, hard).strictTime, true);
  assert.equal(change({ earliest: "" }, hard).strictTime, false);
  assert.equal(
    change({ earliest: "14:00", strictTime: "false" }).strictTime,
    false,
  );
});
