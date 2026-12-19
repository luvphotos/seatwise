import { catalog } from "./room-catalog.mjs";
import { eyeView, venueKey, viewScore } from "./room-model.mjs";
import { discover, isPremiumFormat } from "./discovery.mjs";
import { districts, notes } from "./ny-venues.mjs";

export const venueSlug = (name, address = "") =>
  [name, address]
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function guideRows(room) {
  if (!room.labels || (!room.centers && !room.geometry)) return [];
  return [...room.labels].map((label, i) => {
    const [meters, span, tilt] = room.centers?.[i] ?? [];
    const row = room.geometry ? eyeView(room, i, 0) : { meters, span, tilt };
    return {
      label,
      ...row,
      score: row.scores?.overall ?? viewScore(row, 0.5, room.format === "IMAX"),
    };
  });
}

export function buildDirectory({ venues = [], shows = [] }) {
  const map = new Map();
  function add(v) {
    const slug = venueSlug(v.name, v.address);
    if (!map.has(slug))
      map.set(slug, {
        slug,
        name: v.name,
        address: v.address,
        area: v.area || districts.get(v.id) || v.city,
        miles: v.miles,
        phone: v.phone,
        url: v.url,
        amenities: Array.isArray(v.amenities) ? v.amenities : [],
        note: notes.get(v.id),
        shows: [],
        rooms: catalog
          .filter((r) => venueKey(r.venue) === venueKey(v.name))
          .sort((a, b) => b.screen[0] - a.screen[0]),
      });
    return map.get(slug);
  }
  for (const v of venues) add(v);
  for (const s of shows) add(s).shows.push(s);
  return [...map.values()]
    .map((v) => {
      const films = discover(v.shows).movies;
      const formats = new Set(
        films.flatMap((m) => m.formats).filter(isPremiumFormat),
      );
      const features = new Set(v.amenities);
      for (const f of features) if (isPremiumFormat(f)) formats.add(f);
      for (const room of v.rooms)
        if (isPremiumFormat(room.format)) formats.add(room.format);
      if ([...formats].some((x) => x.startsWith("IMAX ")))
        formats.delete("IMAX");
      const recliners =
        v.shows.some(
          (s) =>
            /reclin/i.test(s.amenities) && !/non[- ]?reclin/i.test(s.amenities),
        ) || v.amenities.some((f) => /recliner/i.test(f));
      if (recliners) formats.add("Recliners");
      return {
        ...v,
        films,
        formats: [...formats],
      };
    })
    .sort(
      (a, b) =>
        (a.miles ?? Infinity) - (b.miles ?? Infinity) ||
        a.name.localeCompare(b.name),
    );
}
