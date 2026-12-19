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
) {
  const queries = areaQueries(names);
  const jobs = days.flatMap((date) => queries.map((q) => ({ ...q, date })));
  const queue = jobs.entries(),
    results = [],
    venues = [];
  const locate = boundaries.then((data) => locateArea(names, data));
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
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, load));
  const shows = new Map();
  for (const rows of results) for (const row of rows) shows.set(row.id, row);
  return {
    place: areaLabel(names),
    shows: [...shows.values()],
    ...(guide ? { venues: venues.flat() } : {}),
  };
}
