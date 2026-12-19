import { maxDays } from "./listings.mjs";
// Saved settings are optional. A blocked or damaged storage entry shouldn't
// prevent a fresh search.
export function stored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Browsers may disable storage or run out of space.
  }
}

function date(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
const time = (value) =>
  typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
    ? value
    : "";
export function schedule(saved, today) {
  let { start, end, preferredDate } = saved;
  if (
    !date(start) ||
    !date(end) ||
    start > end ||
    end < today ||
    Date.parse(end) - Date.parse(start) >= maxDays * 86400000
  )
    start = end = today;
  if (start < today) start = today;
  if (!date(preferredDate) || preferredDate < start || preferredDate > end)
    preferredDate = "";
  const earliest = time(saved.earliest),
    latest = time(saved.latest);
  if (earliest && latest && earliest > latest)
    return {
      start,
      end,
      preferredDate,
      earliest: "",
      latest: "",
      strictTime: false,
    };
  return {
    start,
    end,
    preferredDate,
    earliest,
    latest,
    strictTime: !!(earliest || latest) && saved.strictTime === true,
  };
}

export function savedZone({ zone, cells }) {
  const valid =
    Array.isArray(cells) &&
    cells.length === 192 &&
    cells.every((v) => [0, 1, 2, 3].includes(v));
  const custom = valid && cells.some(Boolean);
  return {
    zone:
      ["center", "nearby", "aisle", "back"].includes(zone) ||
      (zone === "custom" && custom)
        ? zone
        : "anywhere",
    cells: valid ? cells : Array(192).fill(0),
  };
}

export function strings(value) {
  return Array.isArray(value)
    ? [...new Set(value.filter((v) => typeof v === "string"))]
    : [];
}

export function movieSettings(saved, movie) {
  const matches = movie && movie === saved.movie;
  return {
    movie,
    brands: matches ? strings(saved.brands) : [],
    theaters: matches ? strings(saved.theaters) : [],
    picks: matches ? strings(saved.picks) : [],
  };
}
