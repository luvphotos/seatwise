import { span } from "./chat-steps.mjs";
import { addDays, maxDays } from "./listings.mjs";

// What Claude searched for, kept as one plain object the person can read and
// change: movies, start, end, zip, radius, areas, earliest, latest, formats,
// theaters, avoid (theaters left out), without (formats left out) and captions say which showtimes; party, zone, layouts, blocks,
// skip, access and open say which seats. every keeps showtimes where none fit.
const zones = {
  center: "Center",
  nearby: "Near center",
  back: "Back rows",
  aisle: "Aisle",
  custom: "Your painted area",
};
const sides = { sides: "beside you", front: "in front", behind: "behind" };
const short = (title) => title.replace(/ \(\d{4}\)$/, "");
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function clock(value) {
  const [h, m] = value.split(":").map(Number);
  return (
    (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM")
  );
}
function hours({ earliest, latest }) {
  if (earliest && latest) return clock(earliest) + "–" + clock(latest);
  return earliest ? "After " + clock(earliest) : "Before " + clock(latest);
}
function blockText(blocks) {
  const parts = blocks.split("|").filter((b) => b !== "either");
  return parts
    .map((b) => b.split(":"))
    .map(([n, zone]) => n + " " + zone.replaceAll("-", " ").replaceAll("/", " or "))
    .join(" + ") + (parts.length < blocks.split("|").length ? ", either first" : "");
}

// One chip per requirement. `edit` names the editor it opens. Chips without
// `cut` can be changed but not removed, because a search always needs them.
export function chips(f, today) {
  if (!f) return [];
  const list = [];
  const put = (key, edit, icon, label, cut, extra) =>
    list.push({ key, edit, icon, label, cut, ...extra });
  const without = (field, value) => ({ [field]: f[field].filter((v) => v !== value) });
  if (f.movies.length)
    for (const m of f.movies)
      put("movie:" + m, "movie", "film", short(m), without("movies", m));
  else put("movie", "movie", "film", "Any movie", null, { any: true });
  put("dates", "dates", "calendar-days", upper(span(f.start, f.end, today)));
  put(
    "place",
    "place",
    "map-pin",
    f.areas.length ? f.areas.join(", ") : f.zip + " · " + f.radius + " mi",
  );
  if (f.earliest || f.latest)
    put("time", "time", "clock-3", hours(f), { earliest: "", latest: "" });
  for (const t of f.formats)
    put("format:" + t, "format", "", t, without("formats", t), { format: t });
  for (const t of f.theaters)
    put("theater:" + t, "theater", "map-pin", t, without("theaters", t));
  for (const t of f.without ?? [])
    put("without:" + t, "without", "eye-off", "No " + t, without("without", t));
  for (const t of f.avoid ?? [])
    put("avoid:" + t, "avoid", "eye-off", "Not " + t, without("avoid", t));
  if (f.captions !== "hide")
    put(
      "captions",
      "more",
      "info",
      f.captions === "only" ? "Open captions only" : "Open captions included",
      { captions: "hide" },
    );
  if (!f.party) return list;
  put("party", "party", "armchair", f.party + (f.party === 1 ? " seat" : " seats"));
  if (f.blocks) put("blocks", "zone", "locate-fixed", blockText(f.blocks), { blocks: "" });
  else if (f.zone !== "anywhere")
    put("zone", "zone", "locate-fixed", zones[f.zone], { zone: "anywhere" });
  if (f.layouts.length)
    put(
      "layouts",
      "party",
      "columns-2",
      f.layouts.includes("separate") ? "Can sit apart" : "Can split in two",
      { layouts: [] },
    );
  if (f.skip)
    put(
      "skip",
      "more",
      "eye-off",
      "Skip front " + (f.skip === 1 ? "row" : f.skip + " rows"),
      { skip: 0 },
    );
  if (f.open.length)
    put("open", "more", "maximize-2", "Empty seats " + f.open.map((k) => sides[k]).join(", "), {
      open: [],
    });
  if (f.every)
    put("every", "more", "clock-3", "Every showtime", { every: false });
  if (!f.access)
    put("access", "more", "info", "Accessible seats allowed", { access: true });
  return list;
}

// Keep combinations valid, so an edit never asks for something impossible.
export function change(f, patch) {
  const next = { ...f, ...patch };
  if (("party" in patch || "zone" in patch || "layouts" in patch) && !("blocks" in patch))
    next.blocks = "";
  if (next.party < 2) next.layouts = [];
  if (next.end < next.start)
    next["end" in patch ? "start" : "end"] = "end" in patch ? next.end : next.start;
  const last = addDays(next.start, maxDays - 1);
  if (next.end > last) next.end = last;
  if (next.earliest && next.latest && next.earliest > next.latest)
    next["earliest" in patch ? "latest" : "earliest"] = "";
  return next;
}

// “Removed Dolby Cinema · Set 3 seats”, for the chat log.
export function editNote(before, after, today) {
  const a = new Map(chips(before, today).map((c) => [c.key, c]));
  const b = new Map(chips(after, today).map((c) => [c.key, c]));
  const gone = [...a.values()].filter((c) => !b.has(c.key) && !c.any);
  const set = [...b.values()].filter((c) => !c.any && a.get(c.key)?.label !== c.label);
  return [
    gone.length ? "Removed " + gone.map((c) => c.label).join(", ") : "",
    set.length ? "Set " + set.map((c) => c.label).join(", ") : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
export function changedFields(before, after) {
  return Object.keys(after).filter((k) => !same(before?.[k], after[k]));
}
export { same };

// Claude may run several lookups for one request, such as one per movie.
// Describe them together, and keep only limits that every lookup had.
export function combine(finds) {
  const all = (k) => finds.map((f) => f[k]);
  const union = (k) =>
    all(k).every((v) => v.length) ? [...new Set(all(k).flat())] : [];
  return {
    ...finds.at(-1),
    movies: union("movies"),
    // A lookup per place, such as Manhattan then Suffolk, covers them all.
    areas: union("areas").length ? union("areas") : finds.at(-1).areas,
    start: all("start").sort()[0],
    end: all("end").sort().at(-1),
    earliest: all("earliest").every(Boolean) ? all("earliest").sort()[0] : "",
    latest: all("latest").every(Boolean) ? all("latest").sort().at(-1) : "",
    formats: union("formats"),
    theaters: union("theaters"),
    // Left out only if every lookup left it out.
    avoid: (finds[0].avoid ?? []).filter((t) =>
      finds.every((f) => f.avoid?.includes(t)),
    ),
    without: (finds[0].without ?? []).filter((t) =>
      finds.every((f) => f.without?.includes(t)),
    ),
  };
}

// The same facts for Claude, without anything left open.
export function facts(f) {
  const out = {
    movies: f.movies,
    dates: f.start === f.end ? f.start : f.start + " to " + f.end,
    location: f.areas.length ? f.areas : f.zip + " within " + f.radius + " mi",
    earliest: f.earliest,
    latest: f.latest,
    formats: f.formats,
    theaters: f.theaters,
    excludedTheaters: f.avoid ?? [],
    excludedFormats: f.without ?? [],
    openCaptions: f.captions,
    party: f.party,
    zone: f.zone === "custom" ? "painted" : f.zone,
    blocks: f.blocks,
    layouts: f.layouts,
    skipFrontRows: f.skip,
    keepOpen: f.open,
    avoidAccessible: f.access,
    everyShowtime: f.every || "",
  };
  return Object.fromEntries(
    Object.entries(out).filter(([, v]) => (Array.isArray(v) ? v.length : v !== "" && v !== 0)),
  );
}
export const factNames = {
  start: "dates", end: "dates", zip: "location", radius: "location", areas: "location",
  skip: "skipFrontRows", open: "keepOpen", access: "avoidAccessible", captions: "openCaptions",
  avoid: "excludedTheaters", every: "everyShowtime", without: "excludedFormats",
};

// Check different days and theaters first, starting with the evening, instead
// of one theater's whole morning.
export function spread(shows) {
  const late = (s) => {
    const [h, m] = s.time.split(":");
    return Math.abs(h * 60 + +m - 19 * 60);
  };
  const turns = new Map(),
    seen = new Map();
  for (const s of [...shows].sort((a, b) => late(a) - late(b))) {
    const key = s.date + s.name;
    turns.set(s, seen.get(key) ?? 0);
    seen.set(key, turns.get(s) + 1);
  }
  return [...shows].sort((a, b) => turns.get(a) - turns.get(b));
}
