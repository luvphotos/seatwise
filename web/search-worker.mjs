import { venueRecords } from "./venue-records.mjs";
import { dates, isLong, listings, miles, reachable } from "./listings.mjs";
import { areaSearch } from "./area-search.mjs";
import { areaQueries } from "./areas.mjs";
import { formatDistances } from "./discovery.mjs";
// A long search makes many requests, so one that stalls, fails or is cut off
// gets a second try before the whole search gives up.
async function get(path, again = true) {
  let status;
  try {
    const res = await fetch("/api/" + path, {
      signal: AbortSignal.timeout(30000),
    });
    status = res.status;
    if (res.ok) return await res.json();
  } catch {
    status = 0;
  }
  if (again && status !== 422) return get(path, false);
  throw Error(
    status === 422
      ? "Check the ZIP code or try another area."
      : "Listings are unavailable right now. Try again shortly.",
  );
}
// A long search takes a while, so say how far along it is.
const counter = (total) => {
  let done = 0;
  return () => total > 14 && self.postMessage({ progress: ++done / total });
};
// Every date these theaters have showtimes, from Fandango's calendars.
async function listedDates(theaters, start, end) {
  const found = new Set();
  const queue = theaters.values();
  let failed = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (const { id } of queue) {
        const calendar = () => get("calendar?id=" + encodeURIComponent(id));
        try {
          const { showtimeDates } = await calendar();
          for (const date of showtimeDates ?? []) found.add(date);
        } catch {
          failed++;
        }
      }
    }),
  );
  if (theaters.length && failed === theaters.length)
    throw Error("Listings are unavailable right now. Try again shortly.");
  return dates(start, end, [...found]);
}
const center = (p) => p && [p.latitude, p.longitude];
self.onmessage = async ({ data: key }) => {
  try {
    const { zip, radius, start, end, areas, local, wide, guide } =
      Object.fromEntries(new URLSearchParams(key));
    const long = isLong(start, end);
    // The optional Python server has no calendars, so it keeps its own limit.
    if (long && local === "1") throw Error("Choose up to 14 days.");
    const days = long ? [] : dates(start, end);
    if (areas) {
      const boundaries = fetch("/ny-areas.geojson").then((res) => {
        if (!res.ok) throw Error("Couldn’t load New York areas. Please retry.");
        return res.json();
      });
      const names = areas.split(",");
      // Areas have no ZIP code, so distances start from the region's hub.
      const hub = wide
        ? get("place?zip=" + areaQueries(names)[0].zip).catch(() => null)
        : null;
      const result = await areaSearch(
        names,
        days,
        local === "1",
        boundaries,
        get,
        guide === "1",
        counter,
        long ? (near) => listedDates(near, start, end) : null,
      );
      self.postMessage({ ...result, at: center((await hub)?.places?.[0]) });
      return;
    }
    if (long) {
      const [p, { theaters }] = await Promise.all([
        get("place?zip=" + zip),
        get("theaters?" + new URLSearchParams({ zip, radius })),
      ]);
      const at = p.places?.[0];
      if (!at) throw Error("Enter a valid US ZIP code.");
      const near = reachable(zip, theaters).filter(
        (t) => t.geo && miles(at.latitude, at.longitude, t.geo) <= +radius,
      );
      days.push(...(await listedDates(near, start, end)));
    }
    const loaded = counter(days.length);
    const queue = days.entries(),
      results = [],
      soon = [],
      wider = [],
      venues = [];
    const place = get("place?zip=" + zip).then((p) => {
      if (!p.places?.length) throw Error("Enter a valid US ZIP code.");
      return p.places[0];
    });
    // Fetch the ZIP and up to six dates concurrently, keeping source order.
    const load = async () => {
      for (const [index, date] of queue) {
        const [p, day] = await Promise.all([
          place,
          get("day?" + new URLSearchParams({ zip, radius, date })),
        ]);
        day.theaters = reachable(zip, day.theaters);
        if (guide) venues[index] = venueRecords(day.theaters, p, +radius);
        results[index] = listings(day, p, +radius, date);
        soon[index] = listings(day, p, +radius, date, "restricted");
        // The same response covers at least 25 miles. Home names a movie's
        // best screen even when it's outside the chosen radius.
        if (wide) wider[index] = listings(day, p, Math.max(25, +radius), date);
        loaded();
      }
    };
    const [p] = await Promise.all([
      place,
      ...Array.from({ length: Math.min(6, days.length) }, load),
    ]);
    self.postMessage({
      place: p["place name"] + ", " + p["state abbreviation"] + " " + zip,
      shows: results.flat(),
      soon: soon.flat(),
      at: center(p),
      ...(guide ? { venues: venues.flat() } : {}),
      ...(wide ? { formatMiles: formatDistances(wider.flat()) } : {}),
    });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
