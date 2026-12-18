import test from "node:test";
import assert from "node:assert/strict";
import { discover, isImax70, isPremiumFormat } from "../web/discovery.mjs";

let next = 0;
const show = (fields) => ({
  id: "s" + ++next,
  date: "2026-12-18",
  time: "19:00",
  ...fields,
});
const lincoln = {
  name: "AMC Lincoln Square 13",
  address: "1998 Broadway, New York, NY",
  miles: 2.4,
  area: "Manhattan",
};
const empire = { name: "AMC Empire 25", address: "234 W 42nd St", miles: 1.1 };

const sample = [
  show({
    ...lincoln,
    movieTitle: "Dune: Part Three",
    poster: "dune.jpg",
    runtime: "2h 46m",
    rating: "PG-13",
    genres: ["Sci-Fi", "Adventure"],
    formats: ["IMAX 70mm"],
    time: "19:30",
  }),
  show({
    ...lincoln,
    movieTitle: "Dune: Part Three",
    formats: ["IMAX 70mm"],
    time: "12:15",
  }),
  show({
    ...lincoln,
    movieTitle: "Avengers: Doomsday",
    formats: ["Dolby Cinema", "Dolby Atmos"],
  }),
  show({
    ...empire,
    movieTitle: "Dune: Part Three",
    poster: "dune.jpg",
    formats: ["IMAX with Laser"],
  }),
  show({ ...empire, movieTitle: "Wicked: For Good", formats: ["Standard"] }),
];

test("movies group by exact title and sort by showtime count", () => {
  const { movies } = discover(sample);
  assert.deepEqual(
    movies.map((m) => [m.title, m.count, m.venues]),
    [
      ["Dune: Part Three", 3, 2],
      ["Avengers: Doomsday", 1, 1],
      ["Wicked: For Good", 1, 1],
    ],
  );
  const dune = movies[0];
  assert.equal(dune.poster, "dune.jpg");
  assert.equal(dune.runtime, "2h 46m");
  assert.equal(dune.rating, "PG-13");
  assert.deepEqual(dune.genres, ["Sci-Fi", "Adventure"]);
  assert.deepEqual(dune.formats, ["IMAX 70mm", "IMAX with Laser"]);
  // Original records, in time order.
  assert.deepEqual(
    dune.shows.map((s) => s.time),
    ["12:15", "19:00", "19:30"],
  );
  assert.ok(dune.shows.every((s) => sample.includes(s)));
});

test("theaters lead on premium variety, then titles, then distance", () => {
  const { theaters } = discover(sample);
  assert.deepEqual(
    theaters.map((t) => [t.name, t.formats, t.movies, t.count, t.miles]),
    [
      [lincoln.name, ["IMAX 70mm", "Dolby Cinema"], 2, 3, 2.4],
      [empire.name, ["IMAX with Laser"], 2, 2, 1.1],
    ],
  );
  // Sound-only and standard labels never count as a premium screen.
  assert.equal(theaters[0].area, "Manhattan");
  assert.equal(theaters[0].address, lincoln.address);
});

test("a nearer theater wins only when variety and titles tie", () => {
  const far = show({
    name: "Far",
    miles: 30,
    movieTitle: "A",
    formats: ["RPX"],
  });
  const near = show({
    name: "Near",
    miles: 3,
    movieTitle: "A",
    formats: ["RPX"],
  });
  const { theaters } = discover([far, near]);
  assert.deepEqual(
    theaters.map((t) => t.name),
    ["Near", "Far"],
  );
});

test("imax keeps only labelled IMAX 70mm, in order", () => {
  const { imax } = discover([
    ...sample,
    show({ name: "X", movieTitle: "A", formats: ["70mm"] }),
    show({ name: "X", movieTitle: "A", formats: ["IMAX"] }),
    show({
      ...lincoln,
      movieTitle: "Dune: Part Three",
      format: "IMAX 70mm",
      date: "2026-12-17",
      time: "20:00",
    }),
  ]);
  assert.deepEqual(
    imax.map((s) => [s.date, s.time]),
    [
      ["2026-12-17", "20:00"],
      ["2026-12-18", "12:15"],
      ["2026-12-18", "19:30"],
    ],
  );
  assert.ok(isImax70({ formats: ["IMAX 70mm"] }));
  assert.ok(!isImax70({ formats: ["IMAX with Laser", "70mm"] }));
  assert.ok(isPremiumFormat("Dolby Cinema"));
  assert.ok(!isPremiumFormat("Dolby Atmos"));
  assert.ok(!isPremiumFormat("RealD 3D"));
});

test("repeated ids count once", () => {
  const one = sample[0];
  const { movies, theaters, imax } = discover([one, { ...one }, one]);
  assert.equal(movies[0].count, 1);
  assert.equal(theaters[0].count, 1);
  assert.equal(imax.length, 1);
});

test("missing and odd fields never invent data or throw", () => {
  const { movies, theaters, imax } = discover([
    null,
    "nonsense",
    { id: "a" }, // no title and no theater name: belongs in neither list
    { id: "b", movieTitle: "  Spaced  ", name: "Hall", genres: "Drama" },
    { id: "c", movieTitle: "Spaced", name: "Hall", formats: [""], miles: "3" },
  ]);
  assert.deepEqual(
    movies.map((m) => [m.title, m.count]),
    [["Spaced", 2]],
  );
  assert.deepEqual(movies[0], {
    title: "Spaced",
    poster: "",
    runtime: "",
    rating: "",
    genres: [],
    formats: [],
    count: 2,
    venues: 1,
    shows: movies[0].shows,
  });
  assert.equal(theaters.length, 1);
  assert.equal(theaters[0].miles, null); // a string distance is not a number
  assert.deepEqual(theaters[0].formats, []);
  assert.deepEqual(imax, []);
  assert.deepEqual(discover(undefined), { movies: [], theaters: [], imax: [] });
});
