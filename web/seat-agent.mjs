import { revise, validateListing } from "./quick-search.mjs";
import { centerCell, rank, roomScore } from "./ranking.mjs?v=5";
import { flexibility, arrangementsFor } from "./grouping.mjs";
import {
  attributes,
  experienceAllowed,
  rules,
  missing,
} from "./experience.mjs";
import { areaNames } from "./areas.mjs";
import { miles, hasOpenCaptions } from "./listings.mjs";

// Approximate landmark centers. Direction means geographic latitude/longitude,
// not street numbering or walking distance.
export const landmarks = {
  // US Census ACS 2025, Dix Hills CDP (GEOID 3620687).
  dixHills: [40.803322, -73.3374587, "Dix Hills"],
  ccny: [40.8194, -73.95, "CCNY"],
  timesSquare: [40.7575, -73.9858, "Times Square"],
};
const zones = [
  "center-back",
  "center",
  "nearby",
  "anywhere",
  "left",
  "right",
  "front",
  "back",
  "aisle",
  "front-right",
  "front-left",
  "back-left",
  "back-right",
  "behind",
  "in-front",
  "near",
];
const relative = ["behind", "in-front", "near"];
// Ordered size:zone parts. A zone can list several areas, such as back/center.
// A leading "either" lets any part have the first area and the best seats.
export function blocks(value, party) {
  if (!value) return [];
  const list = value.split("|");
  const either = list[0] === "either";
  if (either) list.shift();
  const parts = list.map((part, i) => {
    const [n, zone, ...extra] = part.split(":");
    if (
      !/^(?:[1-9]|1[0-2])$/.test(n) ||
      !zone?.split("/").every((z) => zones.includes(z)) ||
      extra.length ||
      (!i && zone.split("/").some((z) => relative.includes(z)))
    )
      throw Error("Which people should sit together, and where?");
    return { size: +n, zone };
  });
  if (parts.reduce((sum, p) => sum + p.size, 0) !== party)
    throw Error(
      "The groups don’t add up to your party size. How many people are in each group?",
    );
  return either ? Object.assign(parts, { either }) : parts;
}
export function boundaries(value) {
  if (!value) return [];
  return value.split("|").map((part) => {
    const [rule, area, ...rest] = part.split("@");
    const [dir, key, limit, ...extra] = rule.split(":");
    if (
      rest.length ||
      (area !== undefined && (!areaNames.includes(area) || dir === "prefer")) ||
      !Object.hasOwn(landmarks, key) ||
      !["north", "south", "east", "west", "within", "prefer"].includes(dir) ||
      extra.length ||
      (dir === "within"
        ? !(Number(limit) > 0 && Number(limit) <= 100)
        : limit !== undefined)
    )
      throw Error(
        "Try a boundary using Dix Hills, CCNY or Times Square, or give me a ZIP code.",
      );
    const [latitude, longitude, name] = landmarks[key];
    return {
      dir,
      area,
      label:
        (area ? area + " only · " : "") +
        (dir === "within"
          ? `within ${limit} mi of ${name}`
          : dir === "prefer"
            ? `prefer near ${name}`
            : `${dir} of ${name} center`),
      test(show) {
        if (area && show.area !== area) return !!show.area;
        if (!Number.isFinite(show.lat) || !Number.isFinite(show.lon))
          return false;
        if (dir === "within")
          return miles(show.lat, show.lon, { latitude, longitude }) <= +limit;
        return {
          north: show.lat >= latitude,
          south: show.lat <= latitude,
          east: show.lon >= longitude,
          west: show.lon <= longitude,
          prefer: true,
        }[dir];
      },
      distance: (show) => miles(show.lat, show.lon, { latitude, longitude }),
    };
  });
}
export function plan(current, changes, today) {
  // Area searches don't need ZIP defaults. Models sometimes clear both
  // explicitly when switching from a ZIP search to named areas.
  const areaChange = changes.find((c) => c.field === "areas");
  if (areaChange?.value || (!areaChange && current.areas.length))
    changes = changes.filter(
      (c) => !(["zip", "radius"].includes(c.field) && c.value === ""),
    );
  const special = ["blocks", "bounds", "objective"];
  const next = revise(
    current,
    changes.filter((c) => !special.includes(c.field)),
    today,
  );
  const changed = (key) => changes.some((c) => c.field === key);
  if (["zip", "areas"].some(changed)) next.bounds = "";
  if (["party", "zone", "layouts"].some(changed)) next.blocks = "";
  for (const { field, value } of changes)
    if (special.includes(field)) {
      if (typeof value !== "string" || value.length > 240)
        throw Error("Please simplify the seating request.");
      next[field] = value;
    }
  if (
    !["", "quality", "quiet", "early", "close", "room", "cluster"].includes(
      next.objective || "",
    )
  )
    throw Error("Which seating preference matters most?");
  blocks(next.blocks, next.party);
  if (
    boundaries(next.bounds).some((g) => g.area && !next.areas.includes(g.area))
  )
    throw Error("Which areas should the location limit apply to?");
  return next;
}
function fits(group, zone, anchor) {
  if (zone.includes("/"))
    return zone.split("/").some((z) => fits(group, z, anchor));
  // The middle half of the room horizontally, past the front third.
  if (zone === "center-back")
    return group.every(
      (s) => s.depth >= 1 / 3 && Math.abs(s.offset - 0.5) <= 0.25,
    );
  if (zone === "aisle") return group.some((s) => s.aisle);
  if (zone === "center" || zone === "nearby")
    return group.every((s) => centerCell(s.cell, zone === "nearby" ? 1 : 0));
  if (["in-front", "behind", "near"].includes(zone)) {
    const distance = group[0].index - anchor[0].index;
    if (zone === "near")
      return (
        Math.abs(distance) <= 1 &&
        group.some((s) =>
          anchor.some((a) => Math.abs(a.offset - s.offset) <= 0.18),
        )
      );
    return (
      distance === (zone === "behind" ? 1 : -1) &&
      group.some((s) =>
        anchor.some(
          (a) =>
            Math.abs(a.x + a.width / 2 - s.x - s.width / 2) <=
            0.65 * Math.max(a.width, s.width),
        ),
      )
    );
  }
  return group.every(
    (s) =>
      (!zone.includes("left") || s.offset < 0.5) &&
      (!zone.includes("right") || s.offset > 0.5) &&
      (!zone.includes("front") || s.depth < 0.4) &&
      (!zone.includes("back") || s.depth >= 0.65),
  );
}
const average = (group) =>
  group.reduce((n, s) => n + s.quality, 0) / group.length;
// Beam search over disjoint adjacent blocks. Limit work on very large layouts.
// `taken` seats can't start another arrangement, so later ones really differ.
export function arrange(map, parts, p, taken = []) {
  let beam = [{ seats: [], groups: [], value: 0 }];
  for (const { size, zone } of parts) {
    const options = [];
    for (const { group } of arrangementsFor(map, size)) {
      if (
        group.some(
          (s) =>
            s.status !== "A" ||
            s.accessible ||
            s.index < p.skip ||
            (p.sides && s.side) ||
            (p.front && s.front) ||
            (p.behind && s.behind) ||
            (p.zone === "custom" && p.cells[s.cell] === 3),
        )
      )
        continue;
      options.push({ group, value: average(group) });
    }
    const next = [];
    for (const state of beam) {
      const anchor = state.groups[0];
      for (const { group, value } of options) {
        if (
          !fits(group, zone, anchor) ||
          group.some((s) => state.seats.includes(s)) ||
          (!anchor && group.some((s) => taken.includes(s)))
        )
          continue;
        const distance = anchor
          ? Math.hypot(
              group[0].offset - anchor[0].offset,
              group[0].depth - anchor[0].depth,
            )
          : 0;
        const score =
          state.value +
          // Either part may lead, so compare them by seat quality, not size,
          // and let the leading part's view count most.
          value * (parts.either ? (anchor ? 1 : 3) : size) -
          distance * (p.objective === "cluster" ? 100 : 12);
        if (next.length >= 32 && score <= next.at(-1).value) continue;
        next.push({
          seats: state.seats.concat(group),
          groups: [...state.groups, group],
          value: score,
        });
        next.sort((a, b) => b.value - a.value);
        if (next.length > 32) next.pop();
      }
    }
    if (!next.length) return;
    beam = next;
  }
  return beam.find((b) => average(b.seats) >= Number(p.minSeat || 0));
}
// Up to three ways to seat the parts, best first.
export function splits(map, parts, p) {
  const orders = [parts];
  if (parts.either)
    for (const [i, { size }] of parts.entries()) {
      if (orders.some((o) => o[0].size === size)) continue;
      const sizes = [size, ...parts.filter((_, j) => j !== i).map((b) => b.size)];
      orders.push(
        Object.assign(
          parts.map(({ zone }, j) => ({ size: sizes[j], zone })),
          { either: true },
        ),
      );
    }
  const found = [],
    taken = [];
  while (found.length < 3) {
    const [best] = orders
      .map((order) => arrange(map, order, p, taken))
      .filter(Boolean)
      .sort((a, b) => b.value - a.value);
    if (!best) break;
    // The same seats with the parts swapped aren't another choice.
    if (!found.some((f) => f.seats.every((x) => best.seats.includes(x))))
      found.push(best);
    taken.push(...best.groups[0]);
  }
  if (!parts.either || parts.length < 2) return found;
  // Everyone together comes first when the view is good (70 or more) or no
  // worse than the best split. Otherwise it's the second choice.
  const size = parts.reduce((n, b) => n + b.size, 0);
  const whole = arrange(map, [{ size, zone: parts[0].zone }], p);
  if (!whole) return found;
  const view = average(whole.seats);
  const first = !found.length || view >= 70 || view >= average(found[0].seats);
  return first
    ? [whole, ...found.slice(0, 2)]
    : [found[0], whole, ...found.slice(1, 2)];
}
// “Show me all the times” keeps every showtime on the board. Where nothing
// fits the seating rules, show the closest open seats, marked `loose`.
export function everyShowtime(engine, rules, catalog, brand) {
  const anywhere = { ...rules, blocks: "", zone: "anywhere" };
  const simple = { ...anywhere, skip: 0, sides: false, front: false, behind: false };
  const wider = [anywhere, simple, ...(rules.party > 1 ? [{ ...simple, layouts: ["separate"] }] : [])]
    .map((p) => investigator(p, catalog, brand));
  return {
    ...engine,
    evaluate(show, map) {
      const exact = engine.evaluate(show, map);
      if (exact) return exact;
      for (const { evaluate } of wider) {
        const found = evaluate(show, map);
        if (found) return { ...found, loose: true };
      }
    },
    compare: (a, b) => Number(!!a.loose) - Number(!!b.loose) || engine.compare(a, b),
  };
}
export function investigator(draft, catalog, brand) {
  const p = validateListing(draft, catalog, brand);
  const geo = boundaries(p.bounds),
    parts = blocks(p.blocks, p.party),
    required = rules(p.picks);
  const preferred = geo.find((g) => g.dir === "prefer");
  const rows = catalog.filter(
    (s) =>
      (p.movies ?? [p.movie]).includes(s.movieTitle) &&
      (!p.brands.length || p.brands.includes(brand(s))) &&
      (!p.theaters.length || p.theaters.includes(s.name)) &&
      geo.every((g) => g.test(s)) &&
      (p.hideOpenCaptions === false || !hasOpenCaptions(s)) &&
      (!p.heated || /heated/i.test(s.amenities)) &&
      experienceAllowed(s, p.excluded) &&
      !missing(s, required).length,
  );
  const time = (s) =>
    (!p.earliest || s.time >= p.earliest) && (!p.latest || s.time <= p.latest);
  const priority = (s) =>
    Number(p.preferredFormats.some((f) => attributes(s).has(f))) * 15 +
    Number(s.date === p.preferredDate) * 10 +
    Number(time(s)) * 10 +
    (preferred ? 15 / (1 + preferred.distance(s)) : 0);
  const candidates = rows
    .filter((s) => !p.strictTime || time(s))
    .sort(
      (a, b) =>
        priority(b) - priority(a) ||
        a.date.localeCompare(b.date) ||
        a.time.localeCompare(b.time),
    );
  // Sample each date and area before checking another showing in the same
  // bucket. Keep explicit time, location and format priorities ahead of this.
  if (p.objective === "quality") {
    const counts = new Map(),
      turns = new Map();
    for (const show of candidates) {
      const key = JSON.stringify([priority(show), show.date, show.area]);
      const turn = counts.get(key) || 0;
      turns.set(show, turn);
      counts.set(key, turn + 1);
    }
    candidates.sort(
      (a, b) => priority(b) - priority(a) || turns.get(a) - turns.get(b),
    );
  }
  const flex = flexibility({
    ...p,
    ...Object.fromEntries(p.layouts.map((k) => [k, true])),
  });
  const prefs = {
    ...p,
    flex,
    weights: [55, 15, 10, p.areas.length ? 0 : 5, 20],
  };
  function evaluate(show, map) {
    const room = roomScore(show);
    if (map.busy > p.crowd || room.value < p.minRoom) return;
    let r;
    if (parts.length) {
      const groups = splits(map, parts, p).map(({ seats, groups }) => {
        const seat = Math.round(average(seats));
        const together = parts.length > 1 && groups.length === 1;
        return {
          group: seats,
          ...(together ? {} : { blocks: groups }),
          seat,
          score: seat * 0.75 + room.value * 0.15 + (100 - map.busy) * 0.1,
          kind: together ? "together" : "blocks",
          split: groups.length > 1 ? groups[0].length : 0,
        };
      });
      if (!groups.length) return;
      r = { ...show, ...groups[0], map, room: room.value, busy: map.busy, groups };
    } else r = rank(show, map, prefs);
    if (r) r.agent = true;
    return r;
  }
  const value = (r) =>
    priority(r) +
    r.score +
    (p.recline === "prefer" && roomScore(r).recliner ? 10 : 0);
  function compare(a, b) {
    const order = {
      quiet: a.busy - b.busy,
      early: (a.date + a.time).localeCompare(b.date + b.time),
      room: b.room - a.room,
      quality: b.seat - a.seat,
      close: preferred
        ? preferred.distance(a) - preferred.distance(b)
        : a.miles - b.miles,
    };
    return order[p.objective] || value(b) - value(a);
  }
  return {
    p,
    candidates,
    evaluate,
    compare,
    description: [
      (p.movies ?? [p.movie]).join(", "),
      p.start === p.end ? p.start : p.start + " – " + p.end,
      p.areas.join(", ") || p.zip,
      p.strictTime && p.earliest ? "From " + p.earliest : "",
      p.strictTime && p.latest ? "Until " + p.latest : "",
      p.brands.join(", "),
      ...geo.map((g) => g.label),
      p.picks.join(" or "),
      p.preferredFormats.length
        ? "Prefer " + p.preferredFormats.join(" or ")
        : "",
      !parts.length
        ? p.party + (p.party === 1 ? " seat" : " seats") + " · " + p.zone
        : "",
      ...parts.map(
        (b) =>
          b.size +
          " " +
          (b.zone === "center-back"
            ? "center seats, middle to back"
            : b.zone.replaceAll("-", " ").replaceAll("/", " or ")),
      ),
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
