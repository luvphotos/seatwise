// Homepage discovery data. Takes the flat show records that `listings`
// in ./listings.mjs produces and groups them for the browse page. It only
// reads what is already there: nothing here invents a poster, a runtime or
// a distance that the listing did not carry.

// Formats worth highlighting as a premium screen. Picture and motion only,
// so sound-only labels (Dolby Atmos, Dolby Digital), plain 3D and ordinary
// projection notes (Laser projection, 4K Digital, Standard, 35mm) stay out.
const PREMIUM = new Set([
  "IMAX",
  "IMAX with Laser",
  "IMAX 70mm",
  "70mm",
  "Dolby Cinema",
  "RPX",
  "Cinemark XD",
  "PRIME at AMC",
  "XL at AMC",
  "ScreenX",
  "4DX",
  "MX4D",
  "D-BOX",
  "Infinity Vision",
  "HDR by Barco",
  "LOOK PX",
  "APEX",
  "ACX",
  "BTX",
  "XPlus",
]);

export const isPremiumFormat = (label) => PREMIUM.has(label);

// The best version of each kind of screen, biggest draw first. IMAX 70mm
// stands in for every other IMAX and for plain 70mm. Theater brands such as
// PRIME or RPX only appear when a movie has none of the above.
const HOUSE = [
  "XL at AMC",
  "PRIME at AMC",
  "Cinemark XD",
  "RPX",
  "XPlus",
  "BTX",
  "APEX",
  "ACX",
  "LOOK PX",
  "HDR by Barco",
];
const MOTION = ["ScreenX", "4DX", "MX4D", "D-BOX"];
export function topFormats(labels) {
  const best = (names) => names.find((name) => labels.includes(name));
  const imax = best(["IMAX 70mm", "IMAX with Laser", "IMAX"]);
  const film = imax === "IMAX 70mm";
  const top = [
    film && imax,
    best(["Infinity Vision"]),
    !film && imax,
    best(["Dolby Cinema"]),
    !film && best(["70mm"]),
  ].filter(Boolean);
  return top.length ? top : [best(HOUSE), best(MOTION)].filter(Boolean);
}

// The distance to each movie's nearest premium screens: title -> label -> miles.
export function formatDistances(shows) {
  const out = {};
  for (const show of shows) {
    const movie = (out[show.movieTitle] ??= {});
    for (const label of labelsOf(show))
      if (isPremiumFormat(label) && !(movie[label] <= show.miles))
        movie[label] = show.miles;
  }
  return out;
}

// The big cards: the movies with the most showtimes, plus other popular ones
// that have wide artwork. `movies` is already sorted by showtimes.
export const featured = (movies, hasArt) =>
  movies.filter((m, i) => i < 3 || (i < 8 && hasArt(m))).slice(0, 5);

const text = (value) => (typeof value === "string" ? value.trim() : "");
const number = (value) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

// A show's format labels, whichever of the two fields the record carries.
function labelsOf(show) {
  const out = [];
  for (const label of Array.isArray(show.formats) ? show.formats : []) {
    const value = text(label);
    if (value && !out.includes(value)) out.push(value);
  }
  const single = text(show.format);
  if (single && !out.includes(single)) out.push(single);
  return out;
}

// Only a label that says IMAX 70mm counts. Plain 70mm is not IMAX, and
// IMAX with Laser (or bare IMAX) is a different presentation.
export const isImax70 = (show) => labelsOf(show).includes("IMAX 70mm");

// Chronological order for records that keep date and time as separate
// sortable strings ("2026-12-18", "19:45").
const chronological = (a, b) =>
  text(a.date).localeCompare(text(b.date)) ||
  text(a.time).localeCompare(text(b.time));

// Repeated ids are the same showtime seen twice. Records with no usable id
// are kept as they are, because there is nothing to compare them by.
function unique(shows) {
  const seen = new Set(),
    out = [];
  for (const show of Array.isArray(shows) ? shows : []) {
    if (!show || typeof show !== "object") continue;
    const id = text(show.id);
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    out.push(show);
  }
  return out;
}

const first = (shows, key) => {
  for (const show of shows) {
    const value = text(show[key]);
    if (value) return value;
  }
  return "";
};

function genresOf(shows) {
  const out = [];
  for (const show of shows)
    for (const genre of Array.isArray(show.genres) ? show.genres : []) {
      const value = text(genre);
      if (value && !out.includes(value)) out.push(value);
    }
  return out;
}

function nearest(shows) {
  let best = null;
  for (const show of shows) {
    const d = number(show.miles);
    if (d !== null && (best === null || d < best)) best = d;
  }
  return best;
}

function movies(shows) {
  const groups = new Map();
  for (const show of shows) {
    const title = text(show.movieTitle);
    if (!title) continue;
    const group = groups.get(title) ?? { title, shows: [] };
    group.shows.push(show);
    groups.set(title, group);
  }
  return [...groups.values()]
    .map(({ title, shows }) => {
      const formats = [],
        venues = new Set();
      for (const show of shows) {
        for (const label of labelsOf(show))
          if (!formats.includes(label)) formats.push(label);
        const venue = text(show.name);
        if (venue) venues.add(venue);
      }
      return {
        title,
        poster: first(shows, "poster"),
        runtime: first(shows, "runtime"),
        rating: first(shows, "rating"),
        genres: genresOf(shows),
        formats,
        count: shows.length,
        venues: venues.size,
        shows: shows.slice().sort(chronological),
      };
    })
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.venues - a.venues ||
        a.title.localeCompare(b.title),
    );
}

function theaters(shows) {
  const groups = new Map();
  for (const show of shows) {
    const name = text(show.name);
    if (!name) continue;
    const group = groups.get(name) ?? { name, shows: [] };
    group.shows.push(show);
    groups.set(name, group);
  }
  return [...groups.values()]
    .map(({ name, shows }) => {
      const formats = [],
        titles = new Set();
      for (const show of shows) {
        for (const label of labelsOf(show))
          if (isPremiumFormat(label) && !formats.includes(label))
            formats.push(label);
        const title = text(show.movieTitle);
        if (title) titles.add(title);
      }
      return {
        name,
        address: first(shows, "address"),
        miles: nearest(shows),
        area: first(shows, "area"),
        formats,
        count: shows.length,
        movies: titles.size,
        shows: shows.slice().sort(chronological),
      };
    })
    .sort(
      (a, b) =>
        b.formats.length - a.formats.length ||
        b.movies - a.movies ||
        // A theater with no distance sorts after one that has one.
        (a.miles ?? Infinity) - (b.miles ?? Infinity) ||
        a.name.localeCompare(b.name),
    );
}

export function discover(shows) {
  const records = unique(shows);
  return {
    movies: movies(records),
    theaters: theaters(records),
    imax: records.filter(isImax70).sort(chronological),
  };
}

export default discover;
