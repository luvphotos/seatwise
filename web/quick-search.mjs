import { areaNames } from "./areas.mjs";
import { categories, attributes } from "./experience.mjs";
import { arrangements } from "./grouping.mjs";
import { schedule } from "./settings.mjs";

class SearchError extends Error {
  name = "SearchError";
}
const numbers = {
  party: [1, 12],
  crowd: [0, 100],
  skip: [0, 99],
  minSeat: [0, 100],
  minRoom: [0, 100],
  rows: [1, 3],
  spaces: [1, 3],
  minBlock: [1, 3],
};
const lists = {
  areas: areaNames,
  layouts: Object.keys(arrangements),
  preferredFormats: Object.values(categories).flat(),
  picks: Object.values(categories).flat(),
  excluded: Object.values(categories).flat(),
  brands: null,
  theaters: null,
};
const flags = ["strictTime", "access", "sides", "front", "behind", "heated"];
const options = {
  zone: ["anywhere", "center", "nearby", "back", "aisle"],
  recline: ["", "prefer"],
  radius: ["2", "5", "10", "15", "25", "50", "100"],
};
const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
function resolve(value, choices, partial = false) {
  const query = normalize(value);
  const exact = choices.find((x) => normalize(x) === query);
  if (exact) return exact;
  const possible =
    partial && query.length >= 2
      ? choices.filter((x) => normalize(x).includes(query))
      : [];
  if (possible.length === 1) return possible[0];
  if (possible.length)
    throw new SearchError(
      "Which one did you mean? " + possible.slice(0, 3).join(", "),
    );
  throw new SearchError(
    "I couldn’t match “" + value + "” for this search. Try a different choice.",
  );
}

// Treat a model reply as suggestions, never as DOM selectors or executable actions.
export function revise(current, changes, today) {
  const next = { ...current },
    seen = new Set();
  const invalid = () => {
    throw new SearchError(
      "I couldn’t apply those filters. Try a different date, time or seating request.",
    );
  };
  for (const { field, value } of changes) {
    if (typeof value !== "string" || value.length > 500 || seen.has(field))
      invalid();
    seen.add(field);
    const v = value.trim();
    if (Object.hasOwn(numbers, field)) {
      const [a, b] = numbers[field];
      if (!/^\d+$/.test(v) || +v < a || +v > b) invalid();
      next[field] = +v;
    } else if (Object.hasOwn(lists, field)) {
      const names = v ? v.split("|").map((x) => x.trim()) : [];
      if (names.some((x) => !x) || names.length > 30) invalid();
      next[field] = [
        ...new Set(
          names.map((name) =>
            lists[field] ? resolve(name, lists[field]) : name,
          ),
        ),
      ];
    } else if (flags.includes(field)) {
      if (!["true", "false"].includes(v)) invalid();
      next[field] = v === "true";
    } else if (Object.hasOwn(options, field) && options[field].includes(v))
      next[field] = v;
    else if (
      (field === "zip" && /^\d{5}$/.test(v)) ||
      (field === "movie" && v) ||
      ["start", "end", "earliest", "latest", "preferredDate"].includes(field)
    )
      next[field] = v;
    else invalid();
  }
  if (seen.has("zip") || seen.has("radius")) {
    if (seen.has("areas") && next.areas.length) invalid();
    next.areas = [];
  }
  if (seen.has("start") && !seen.has("end")) next.end = next.start;
  if (
    !seen.has("preferredDate") &&
    (next.preferredDate < next.start || next.preferredDate > next.end)
  )
    next.preferredDate = "";
  // A requested time window is binding unless the user said it was a preference.
  if (!next.earliest && !next.latest) next.strictTime = false;
  else if (
    (seen.has("earliest") || seen.has("latest")) &&
    !seen.has("strictTime")
  )
    next.strictTime = true;
  for (const [key, val] of Object.entries(schedule(next, today)))
    if (next[key] !== val) invalid();
  if (next.layouts.includes("separate")) {
    if (seen.has("minBlock") && next.minBlock > 1) invalid();
    next.layouts = ["separate"];
    next.minBlock = 1;
  }
  if (next.minBlock * 2 > next.party) {
    if (seen.has("minBlock") && next.minBlock > 1) invalid();
    next.minBlock = Math.max(1, Math.floor(next.party / 2));
  }
  if (seen.has("excluded") && !seen.has("picks"))
    next.picks = next.picks.filter((t) => !next.excluded.includes(t));
  else if (seen.has("picks") && !seen.has("excluded"))
    next.excluded = next.excluded.filter((t) => !next.picks.includes(t));
  if (next.picks.some((t) => next.excluded.includes(t))) invalid();
  return next;
}

export function validateListing(next, catalog, brand) {
  const unique = (arr) => [...new Set(arr)];
  if (!catalog.length)
    throw new SearchError(
      "No listings for those dates and locations. Try another day or a wider area.",
    );
  if (!next.movie) throw new SearchError("Which movie would you like to see?");
  const movie = resolve(
    next.movie,
    unique(catalog.map((s) => s.movieTitle)),
    true,
  );
  const rows = catalog.filter((s) => s.movieTitle === movie);
  const brands = next.brands.map((b) =>
    resolve(b, unique(rows.map(brand)), true),
  );
  const available = rows.filter(
    (s) => !brands.length || brands.includes(brand(s)),
  );
  const theaters = next.theaters.map((t) =>
    resolve(t, unique(available.map((s) => s.name)), true),
  );
  const venues = available.filter(
    (s) => !theaters.length || theaters.includes(s.name),
  );
  for (const option of next.picks)
    if (!venues.some((s) => attributes(s).has(option)))
      throw new SearchError(
        "No " +
          option +
          " listings for " +
          movie +
          " at those theaters. Try another date or format.",
      );
  return { ...next, movie, brands, theaters };
}
