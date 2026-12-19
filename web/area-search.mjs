import { venueRecords } from "./venue-records.mjs";
import { areaLabel, areaQueries, locateArea } from "./areas.mjs";
import { listings } from "./listings.mjs";

export async function areaSearch(
  names,
  days,
  local,
  boundaries,
  get,
  guide = false,
  counter = () => () => {},
  listed = null,
) {
  const queries = areaQueries(names);
  const locate = boundaries.then((data) => locateArea(names, data));
  let jobs = days.flatMap((date) => queries.map((q) => ({ ...q, date })));
  // A long search asks each region only for dates its theaters list.
  if (listed) {
    const areaAt = await locate;
    jobs = [];
    for (const q of queries) {
      const { theaters } = await get(
        "theaters?" +
          new URLSearchParams({ zip: q.zip, radius: Math.floor(q.radius / 2) }),
      );
      const near = theaters.filter(
        (t) => t.geo && (!t.state || t.state === "NY") && areaAt(t.geo),
      );
      for (const date of await listed(near)) jobs.push({ ...q, date });
    }
    jobs.sort((a, b) => a.date.localeCompare(b.date));
  }
  const loaded = counter(jobs.length);
  const queue = jobs.entries(),
    results = [],
    soon = [],
    venues = [];
  async function load() {
    for (const [i, { zip, radius, date }] of queue) {
      // The hosted day endpoint doubles the requested range (minimum 25 mi).
      const path = local
        ? "shows?" +
          new URLSearchParams({ zip, radius, start: date, end: date })
        : "day?" +
          new URLSearchParams({ zip, radius: Math.floor(radius / 2), date });
      const [areaAt, data] = await Promise.all([locate, get(path)]);
      if (local) {
        results[i] = data.shows.flatMap((show) => {
          const area = areaAt(show);
          return area ? [{ ...show, area, miles: null }] : [];
        });
      } else {
        const theaters = [];
        for (const t of data.theaters ?? []) {
          if (t.state && t.state !== "NY") continue;
          const area = areaAt(t.geo);
          if (area) theaters.push({ ...t, area });
        }
        if (guide) venues[i] = venueRecords(theaters);
        results[i] = listings({ theaters }, null, null, date);
        soon[i] = listings({ theaters }, null, null, date, "restricted");
      }
      loaded();
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, jobs.length) }, load));
  const once = (lists) => [
    ...new Map(lists.flat().map((row) => [row.id, row])).values(),
  ];
  return {
    place: areaLabel(names),
    shows: once(results),
    soon: once(soon),
    ...(guide ? { venues: venues.flat() } : {}),
  };
}
