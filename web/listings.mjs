import aliases from "./aliases.mjs";

const clean = (s = "") => s.trim().replace(/\s+/g, " ");
const normalized = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const lookup = (s) => (Object.hasOwn(aliases, s) ? aliases[s] : null);
// Open captions appear on the screen for everyone. Closed caption
// equipment and foreign-language subtitles are separate listing features.
const openCaption = /\bopen[\s-]*caption(?:s|ed|ing)?\b/i;
export function hasOpenCaptions(show) {
  return (
    show.openCaptions === true ||
    [show.amenities, show.format, ...(show.formats ?? [])].some((label) =>
      openCaption.test(label),
    )
  );
}
export function formats(header, amenities, film) {
  const labels = new Set();
  function add(s) {
    const value = clean(s),
      key = normalized(value);
    if (value && key !== "format" && key !== "premium format")
      labels.add(lookup(key) || value);
  }
  for (const f of film ?? []) add(f.filterName);
  add(header);
  for (const item of amenities) {
    const key = normalized(item);
    if (key === "prime 3d at amc") {
      add("PRIME at AMC");
      add("3D");
    } else if (lookup(key)) add(item);
  }
  if (labels.has("IMAX with Laser") || labels.has("IMAX 70mm"))
    labels.delete("IMAX");
  if (labels.has("RealD 3D")) labels.delete("3D");
  return labels.size ? [...labels] : [header];
}

// Vincenty's inverse formula on WGS84. Only local distances (< 100 mi) matter.
export function miles(lat, lon, geo) {
  const rad = Math.PI / 180,
    f = 1 / 298.257223563,
    b = 6378137 * (1 - f);
  const u = Math.atan((1 - f) * Math.tan(lat * rad)),
    v = Math.atan((1 - f) * Math.tan(geo.latitude * rad));
  const su = Math.sin(u),
    cu = Math.cos(u),
    sv = Math.sin(v),
    cv = Math.cos(v);
  const L = (geo.longitude - lon) * rad;
  let lambda = L;
  for (let i = 0; i < 24; i++) {
    const sl = Math.sin(lambda),
      cl = Math.cos(lambda);
    const s = Math.hypot(cv * sl, cu * sv - su * cv * cl),
      c = su * sv + cu * cv * cl;
    if (!s) return c > 0 ? 0 : Infinity;
    const angle = Math.atan2(s, c),
      sinA = (cu * cv * sl) / s,
      a2 = 1 - sinA * sinA;
    const m = a2 > 1e-14 ? c - (2 * su * sv) / a2 : 0;
    const C = (f / 16) * a2 * (4 + f * (4 - 3 * a2));
    const next =
      L + (1 - C) * f * sinA * (angle + C * s * (m + C * c * (2 * m * m - 1)));
    if (Math.abs(next - lambda) < 1e-12) {
      const k = a2 * (1 / (1 - f) ** 2 - 1);
      const A = 1 + (k / 16384) * (4096 + k * (-768 + k * (320 - 175 * k)));
      const B = (k / 1024) * (256 + k * (-128 + k * (74 - 47 * k)));
      const correction =
        B *
        s *
        (m +
          (B / 4) *
            (c * (2 * m * m - 1) -
              (B / 6) * m * (4 * s * s - 3) * (4 * m * m - 3)));
      return (b * A * (angle - correction)) / 1609.344;
    }
    lambda = next;
  }
  return Infinity;
}
function runtime(minutes) {
  const h = Math.floor(minutes / 60),
    m = minutes % 60;
  return [h > 0 ? h + "h" : "", m > 0 ? m + "m" : ""].filter(Boolean).join(" ");
}
// A radius is a straight line, so Long Island and the Connecticut shore look
// close across the Sound. By road they're an hour or more apart.
const island = /^11[5789]/;
const acrossSound = /^(06|105)/;
export function reachable(zip, theaters = []) {
  const far = island.test(zip) ? acrossSound : acrossSound.test(zip) ? island : null;
  return far
    ? theaters.filter((t) => !far.test(t.fullAddress?.match(/\b(\d{5})(-\d{4})?\s*$/)?.[1] ?? ""))
    : theaters;
}
// `type` is Fandango's own: “available”, or “restricted” for showtimes that are
// listed before tickets go on sale. Those have no seat map yet.
export function listings(data, place, radius, date, type = "available") {
  const options = new Map();
  const nearby = (data.theaters ?? [])
    .filter((t) => t.geo && t.movies?.length)
    .map((t) => ({
      t,
      d: place ? miles(place.latitude, place.longitude, t.geo) : null,
    }))
    .filter((x) => !place || x.d <= radius)
    .sort((a, b) => a.d - b.d);
  for (const { t, d } of nearby)
    for (const m of t.movies) {
      const meta = {
        name: t.name,
        lat: Number(t.geo.latitude),
        lon: Number(t.geo.longitude),
        address: t.fullAddress,
        ...(place
          ? { miles: Math.round(d * 10) / 10 }
          : { area: t.area, miles: null }),
        movieTitle: clean(m.title),
        poster: m.poster?.size?.["300"] || "",
        rating:
          m.rating === "PG13"
            ? "PG-13"
            : m.rating === "NC17"
              ? "NC-17"
              : m.rating,
        runtime: runtime(m.runtime),
        genres: m.genres?.slice(0, 2) ?? [],
      };
      for (const variant of m.variants ?? [])
        for (const group of variant.amenityGroups ?? []) {
          const names = (group.amenities ?? []).map((a) => clean(a.name));
          if (!names.includes("Reserved seating")) continue;
          const amenities = clean(group.amenityString),
            extras = [...names, ...amenities.split(",")];
          for (const show of group.showtimes ?? []) {
            const id = show.showtimeHashCode;
            if (
              show.type !== type ||
              show.expired ||
              !/^v2-[a-f0-9]{64}$/.test(id)
            )
              continue;
            const [day, time] = show.ticketingDate.split("+");
            if (date !== day || !/^\d\d?:[0-5]\d$/.test(time)) continue;
            const labels = formats(
              clean(variant.filmFormatHeader),
              extras,
              show.filmFormat,
            );
            const openCaptions = [
              variant.filmFormatHeader,
              ...extras,
              ...labels,
            ].some((label) => openCaption.test(label));
            const prior = options.get(id);
            if (prior) {
              prior.openCaptions ||= openCaptions;
              for (const label of labels)
                if (!prior.formats.includes(label)) prior.formats.push(label);
              continue;
            }
            const [h, min] = time.split(":");
            const displayTime =
              (+h % 12 || 12) + ":" + min + (+h < 12 ? " AM" : " PM");
            const url = show.ticketingJumpPageURL;
            options.set(id, {
              ...meta,
              date,
              time: time.padStart(5, "0"),
              displayTime,
              format: labels[0],
              formats: labels,
              amenities,
              openCaptions,
              id,
              ticketUrl: /^https:\/\/(tickets|www)\.fandango\.com\//.test(url)
                ? url
                : "",
            });
          }
        }
    }
  return [...options.values()];
}
// The last date of a search that has no end: every date Fandango lists,
// however far ahead a presale is.
export const openEnd = "2099-12-31";
export const addDays = (date, n) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
// "2026-12-19 to 2026-12-27", in words Claude and the results can use.
export const dateRange = (start, end) =>
  start === end
    ? start
    : end === openEnd
      ? "every date listed from " + start
      : start + " to " + end;
// Two weeks are searched day by day. Past that, theater calendars (`listed`)
// say which dates have showtimes, so there is no limit on how far ahead.
const everyDay = 14;
export const isLong = (start, end) => end > addDays(start, everyDay - 1);
export function dates(start, end, listed) {
  const n = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  if (!Number.isInteger(n) || n < 1)
    throw Error("The last date must be on or after the first.");
  const days = Array.from({ length: listed ? Math.min(n, everyDay) : n }, (_, i) =>
    addDays(start, i),
  );
  if (!listed) return days;
  return [
    ...new Set([...days, ...listed.filter((d) => d >= start && d <= end)]),
  ].sort();
}
