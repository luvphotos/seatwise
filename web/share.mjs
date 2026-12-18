import { areaNames } from "./areas.mjs";
import { schedule, savedZone } from "./settings.mjs";
import { flexibility, arrangements } from "./grouping.mjs";

// Only public search criteria belong in the URL. Omit defaults to keep links short.
const cellCodes =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const lists = [
  "areas",
  "brands",
  "theaters",
  "picks",
  "excluded",
  "preferredFormats",
];
const flags = ["access", "sides", "front", "behind", "heated"];
const defaults = {
  crowd: 100,
  skip: 0,
  minSeat: 0,
  minRoom: 0,
  w0: 35,
  w1: 20,
  w2: 10,
  w3: 10,
  w4: 25,
};
const sorts = ["score", "seat", "room", "time", "miles", "busy"];
export function searchHash(s, sort = "score") {
  const p = new URLSearchParams({ movie: s.movie, start: s.start });
  if (s.end !== s.start) p.set("end", s.end);
  if (!s.areas.length) {
    p.set("zip", s.zip);
    p.set("radius", s.radius);
  }
  for (const key of lists) for (const item of s[key] ?? []) p.append(key, item);
  for (const key of ["preferredDate", "earliest", "latest"])
    if (s[key]) p.set(key, s[key]);
  if (s.advanced.hideOpenCaptions === false) p.set("hideOpenCaptions", "0");
  if (s.strictTime) p.set("strict", "1");
  p.set("party", s.party);
  if (s.zone !== "anywhere") p.set("zone", s.zone);
  if (s.zone === "custom") {
    let cells = "";
    for (let i = 0; i < 192; i += 3)
      cells += cellCodes[s.cells[i] * 16 + s.cells[i + 1] * 4 + s.cells[i + 2]];
    p.set("cells", cells);
  }
  const flex = flexibility(s.flex);
  for (const key of Object.keys(arrangements))
    if (flex[key]) p.append("layout", key);
  for (const key of ["rows", "spaces", "minBlock"])
    if (flex[key] !== 1) p.set(key, flex[key]);
  for (const key of flags)
    if (s.advanced[key] !== (key === "access"))
      p.set(key, s.advanced[key] ? "1" : "0");
  for (const [key, n] of Object.entries(defaults))
    if (s.advanced[key] && +s.advanced[key] !== n) p.set(key, s.advanced[key]);
  if (s.advanced.recline === "prefer") p.set("recline", "prefer");
  if (sort !== "score") p.set("sort", sort);
  return "#search=" + p;
}
export function sharedSearch(hash, today) {
  if (!hash.startsWith("#search=")) return null;
  const fail = () => {
    throw Error("This search link is incomplete or invalid.");
  };
  if (hash.length > 16000) fail();
  const p = new URLSearchParams(hash.slice(8));
  const get = (k) => p.get(k) ?? "";
  const s = {
    movie: get("movie"),
    start: get("start"),
    end: get("end") || get("start"),
    preferredDate: get("preferredDate"),
    earliest: get("earliest"),
    latest: get("latest"),
    strictTime: get("strict") === "1",
    party: +get("party"),
    zone: get("zone") || "anywhere",
    sort: get("sort") || "score",
    advanced: {},
    flex: {},
  };
  if (
    !s.movie ||
    s.movie.length > 500 ||
    !Number.isInteger(s.party) ||
    s.party < 1 ||
    s.party > 12 ||
    !sorts.includes(s.sort)
  )
    fail();
  // Validate the original range before dropping days that have passed.
  const original = schedule(s, "1970-01-01");
  for (const [key, val] of Object.entries(original)) if (s[key] !== val) fail();
  if (s.end < today)
    throw Error("The dates for this shared search have passed.");
  if (s.start < today) {
    s.start = today;
    if (s.preferredDate < today) s.preferredDate = "";
  }
  for (const key of lists) {
    s[key] = p.getAll(key);
    if (s[key].length > 100 || s[key].some((x) => !x || x.length > 300)) fail();
  }
  if (s.areas.length) {
    if (s.areas.some((a) => !areaNames.includes(a))) fail();
  } else {
    s.zip = get("zip");
    s.radius = get("radius");
    if (
      !/^\d{5}$/.test(s.zip) ||
      !["2", "5", "10", "15", "25", "50", "100"].includes(s.radius)
    )
      fail();
  }
  if (s.zone === "custom") {
    if (!/^[\w-]{64}$/.test(get("cells"))) fail();
    s.cells = [...get("cells")].flatMap((c) => {
      const n = cellCodes.indexOf(c);
      return [n >> 4, (n >> 2) & 3, n & 3];
    });
  }
  if (savedZone(s).zone !== s.zone) fail();
  for (const key of p.getAll("layout")) {
    if (!Object.hasOwn(arrangements, key)) fail();
    s.flex[key] = true;
  }
  for (const key of ["rows", "spaces", "minBlock"]) {
    if (p.has(key) && !/^[123]$/.test(get(key))) fail();
    s.flex[key] = +get(key) || 1;
  }
  for (const key of flags)
    s.advanced[key] = p.has(key) ? get(key) === "1" : key === "access";
  for (const [key, n] of Object.entries(defaults)) {
    const v = p.get(key) ?? String(n);
    if (!/^\d{1,3}$/.test(v) || +v > (key === "skip" ? 99 : 100)) fail();
    s.advanced[key] = v;
  }
  s.advanced.hideOpenCaptions = get("hideOpenCaptions") !== "0";
  s.advanced.recline = get("recline") === "prefer" ? "prefer" : "";
  return s;
}

// Link readers cannot see the fragment. Only copy the public card fields
// into the query string, never the ZIP, specific theaters or advanced settings.
export function previewQuery(s) {
  const query = new URLSearchParams({
    film: s.movie,
    day: s.start,
    seats: String(s.party),
  });
  if (s.end !== s.start) query.set("through", s.end);
  if (s.areas.length)
    query.set(
      "area",
      s.areas.slice(0, 2).join(", ") +
        (s.areas.length > 2 ? " +" + (s.areas.length - 2) : ""),
    );
  if (s.zone !== "anywhere") query.set("zone", s.zone);
  return query.toString();
}
