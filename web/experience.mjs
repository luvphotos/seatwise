import { formatOptions } from "./formats.mjs";
export const categories = {
  "Screen experience": [
    "IMAX",
    "Dolby Cinema",
    "RPX",
    "PRIME",
    "Cinemark XD",
    "XPlus",
    "Standard",
  ],
  Certification: ["Infinity Vision"],
  Projection: ["Laser", "35mm", "70mm"],
  Presentation: ["2D", "3D"],
  Seating: ["Recliners", "Heated recliners", "Traditional"],
  "More experiences": [
    "4DX",
    "ScreenX",
    "D-BOX",
    "XL at AMC",
    "BTX",
    "MX4D",
    "APEX",
    "ACX",
    "LOOK PX",
  ],
};
const cache = new WeakMap();
export function attributes(s) {
  if (cache.has(s)) return cache.get(s);
  const tags = new Set(formatOptions(s));
  const info = [...tags, s.amenities || ""].join(", ");
  if (/\bPRIME\b/i.test(info)) tags.add("PRIME");
  if (/\blaser\b/i.test(info)) tags.add("Laser");
  if (/\b35\s*mm\b/i.test(info)) tags.add("35mm");
  if (/\b2D\b/i.test(info)) tags.add("2D");
  if (/reclin/i.test(info) && !/non[- ]?reclin/i.test(info))
    tags.add("Recliners");
  if (/heated[^,]*reclin|reclin[^,]*heated/i.test(info))
    tags.add("Heated recliners");
  if (/traditional seat|non-reclining seats/i.test(info))
    tags.add("Traditional");
  cache.set(s, tags);
  return tags;
}
export function rules(picks) {
  return Object.entries(categories)
    .map(([name, tags]) => [name, tags.filter((t) => picks.includes(t))])
    .filter(([, tags]) => tags.length);
}
export function summary(picks, excluded = []) {
  const requested = rules(picks)
    .map(([, tags]) => tags.join(" or "))
    .join(" + ");
  return [requested, excluded.length ? "Exclude " + excluded.join(", ") : ""]
    .filter(Boolean)
    .join(" · ");
}
export function experienceAllowed(show, excluded = []) {
  return !excluded.some((tag) => attributes(show).has(tag));
}

// Moving a choice between sides never leaves conflicting instructions.
export function toggleExperience({ picks, excluded }, tag, exclude) {
  const toggle = (list) =>
    list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag];
  return exclude
    ? { picks: picks.filter((t) => t !== tag), excluded: toggle(excluded) }
    : { picks: toggle(picks), excluded: excluded.filter((t) => t !== tag) };
}
export function missing(s, groups) {
  const tags = attributes(s);
  return groups.filter(([, options]) => !options.some((t) => tags.has(t)));
}
export function facets(rows, picks, excluded = []) {
  const eligible = rows.filter((s) => experienceAllowed(s, excluded));
  const groups = rules(picks);
  const matching = eligible.filter((s) => !missing(s, groups).length);
  const sections = [];
  for (const [name, tags] of Object.entries(categories)) {
    const others = groups.filter(([key]) => key !== name);
    const possible = eligible.filter((s) => !missing(s, others).length);
    const chips = [];
    for (const tag of tags) {
      const count = possible.filter((s) => attributes(s).has(tag)).length;
      const manual = picks.includes(tag);
      if (excluded.includes(tag)) {
        chips.push({ tag, count: 0, manual: false, state: "excluded" });
        continue;
      }
      if (!count && !manual) continue;
      const hits = matching.filter((s) => attributes(s).has(tag)).length;
      const auto =
        !manual &&
        (picks.length > 0 || hits === matching.length) &&
        !groups.some(([key]) => key === name) &&
        hits > 0;
      chips.push({
        tag,
        count,
        manual,
        state: manual
          ? "required"
          : auto
            ? hits === matching.length
              ? "included"
              : "some"
            : "",
      });
    }
    if (chips.length) sections.push({ name, chips });
  }
  return { sections, total: matching.length };
}
const minutes = (time) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export function partition(rows, filter) {
  const exact = [],
    alternatives = [],
    groups = rules(filter.picks);
  for (const s of rows) {
    if (!experienceAllowed(s, filter.excluded)) continue;
    const reasons = [];
    const delta = Math.max(
      0,
      filter.from ? minutes(filter.from) - minutes(s.time) : 0,
      filter.to ? minutes(s.time) - minutes(filter.to) : 0,
    );
    if (delta > 60) continue;
    if (delta) reasons.push(delta + " min outside your window");
    if (!filter.venue(s)) reasons.push("Different theater");
    const misses = missing(s, groups);
    if (misses.some(([key]) => key === "Seating" || key === "Presentation"))
      continue;
    if (misses.length) {
      const requested = misses.map(([, tags]) => tags.join(" or ")).join(" + ");
      reasons.push(
        (s.formats || [s.format]).join(" + ") + " instead of " + requested,
      );
    }
    if (!reasons.length) exact.push(s);
    else alternatives.push({ ...s, reasons, delta });
  }
  alternatives.sort(
    (a, b) =>
      a.reasons.length - b.reasons.length ||
      a.delta - b.delta ||
      a.miles - b.miles,
  );
  return { exact, alternatives };
}
