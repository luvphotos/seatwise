import test from "node:test";
import assert from "node:assert/strict";
import { hasOpenCaptions, listings } from "../web/listings.mjs";
import { investigator } from "../web/seat-agent.mjs";
import { searchHash, sharedSearch } from "../web/share.mjs";

const day = "2026-12-19";
const settings = {
  start: day,
  end: day,
  movie: "Example",
  zone: "anywhere",
  party: 2,
  zip: "10001",
  radius: "5",
  areas: [],
  brands: [],
  theaters: [],
  picks: [],
  excluded: [],
  preferredFormats: [],
  layouts: [],
  advanced: { access: true },
};
test("open captions are distinct from closed captions, subtitles and missing data", () => {
  for (const amenities of [
    "Open caption",
    "OPEN CAPTIONS",
    "Open-Captioned",
    "Reserved seating, Open Captioning",
  ])
    assert.ok(hasOpenCaptions({ amenities }));
  for (const amenities of [
    "Closed caption",
    "Closed captioning available",
    "English subtitles",
    undefined,
  ])
    assert.equal(hasOpenCaptions({ amenities }), false);
});
test("duplicate listings retain caption metadata and Quick search honors the switch", () => {
  const group = (key, name) => ({
    amenityString: "Reserved seating",
    amenities: [{ name: "Reserved seating" }, { name }],
    showtimes: [
      {
        type: "available",
        ticketingDate: day + "+14:30",
        showtimeHashCode: "v2-" + key.repeat(64),
      },
    ],
  });
  const movie = {
    title: "Example",
    variants: [
      {
        filmFormatHeader: "Standard",
        amenityGroups: [
          group("a", "Laser"),
          group("a", "Open caption"),
          group("b", "Closed caption"),
        ],
      },
    ],
  };
  const rows = listings(
    {
      theaters: [
        {
          geo: { latitude: 40, longitude: -73 },
          name: "Cinema",
          movies: [movie],
        },
      ],
    },
    null,
    null,
    day,
  );
  assert.deepEqual(rows.map(hasOpenCaptions), [true, false]);
  assert.deepEqual(investigator(settings, rows, () => "Other").candidates, [
    rows[1],
  ]);
  assert.equal(
    investigator({ ...settings, hideOpenCaptions: false }, rows, () => "Other")
      .candidates.length,
    2,
  );
});
test("shared searches hide open captions by default and preserve an opt-out", () => {
  for (const hideOpenCaptions of [undefined, true, false]) {
    const hash = searchHash({
      ...settings,
      advanced: { access: true, hideOpenCaptions },
    });
    assert.equal(
      sharedSearch(hash, day).advanced.hideOpenCaptions,
      hideOpenCaptions !== false,
    );
  }
});
