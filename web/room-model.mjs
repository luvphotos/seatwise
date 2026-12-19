import { catalog } from "./room-catalog.mjs";

export function venueKey(name) {
  return name
    .toLowerCase()
    .replace(/\bloews\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Never infer a premium room from the theater name alone.
export function findRoom(show, map, records = catalog) {
  const name = venueKey(show.name || "");
  const formats = show.formats ?? [show.format];
  return records.find((room) => {
    if (venueKey(room.venue) !== name) return false;
    if (room.room === null)
      return formats.some((format) => /^IMAX\b/i.test(format));
    if (Number(map.room) !== room.room) return false;
    const screen = formats.find((f) =>
      /^(IMAX|Dolby Cinema|PRIME|XL at AMC)\b/i.test(f),
    );
    return (
      !screen || screen.toLowerCase().startsWith(room.format.toLowerCase())
    );
  });
}

// Match all row labels in order so a balcony, aisle or skipped letter never
// shifts an angle onto the wrong row. Accept only documented capacity variants.
export function modelRows(profile, map) {
  if (!profile?.centers && !profile?.geometry) return null;
  if (map.rows.length !== profile.labels.length) return null;
  if (!map.rows.every((row, i) => row.label === profile.labels[i])) return null;
  const count = map.layout.seats.length;
  if (count !== profile.seats && count !== profile.observedSeats) return null;

  if (profile.geometry)
    return map.rows.map((_, i) => eyeView(profile, i, 0));
  return profile.centers.map(([meters, span, tilt]) => ({
    meters,
    span,
    tilt,
  }));
}

// Seatwise's own comfort heuristic, not an optical standard or a user rating.
// Use center-row optics and a separate lateral penalty: a chart cannot supply
// a physical seat pitch or a precise angle for an individual off-center seat.
export function viewScore(row, offset, imax) {
  const target = imax ? 60 : 50;
  const sizePenalty = Math.abs(row.span - target) * 0.75;
  const tiltPenalty = Math.max(0, Math.abs(row.tilt) - 4) * 1.6;
  const sidePenalty = Math.abs(offset - 0.5) * 86;
  return Math.max(0, Math.round(100 - sizePenalty - tiltPenalty - sidePenalty));
}

// What someone sees from a point in the room. `across` is meters from the
// center line, negative to the left when facing the screen. The screen counts
// as flat: its curve isn't published.
const degrees = (r) => (r * 180) / Math.PI;
export function eyeView({ geometry: g, screen: [width], picture }, row, across) {
  const back = g.front + g.run * row,
    below = g.below - g.rise * row,
    level = Math.hypot(across, back);
  const edge = (x) => [x - across, below, back];
  const left = edge(-width / 2),
    right = edge(width / 2);
  const dot = left.reduce((n, v, i) => n + v * right[i], 0);
  const view = {
    meters: Math.hypot(level, below),
    // How much of your view the picture fills from side to side.
    span: degrees(Math.acos(dot / (Math.hypot(...left) * Math.hypot(...right)))),
    tilt: degrees(Math.atan2(below, level)),
    top: degrees(Math.atan2(below + picture / 2, level)),
    side: degrees(Math.atan2(across, back)),
  };
  const clamp = (n) => Math.max(0, Math.min(100, n));
  // IMAX designed its theaters for pictures at least 60 degrees wide. SMPTE
  // EG 18-1994 (archived) puts the start of discomfort at 35 degrees up to the
  // top of the picture and 15 degrees to the side. The slopes are our own.
  const off = Math.abs(view.side);
  const size = clamp(
    100 - Math.max(0, 60 - view.span) * 2 - Math.max(0, view.span - 70) * 1.5,
  );
  const neck = clamp(100 - Math.max(0, view.top - 30) * 3);
  const center = clamp(100 - off * 1.2 - Math.max(0, off - 15) * 1.8);
  const overall = clamp(
    100 - (100 - size) * 0.3 - (100 - neck) * 0.9 - (100 - center) * 0.9,
  );
  const scores = { overall, size, neck, center };
  for (const k in scores) scores[k] = Math.round(scores[k]);
  return { ...view, scores };
}

// Every seat's own view, for rooms with full geometry. The chart gives the
// distance across, scaled so its row spacing matches the room's.
export function seatViews(profile, map) {
  const { seats } = map.layout;
  const mid = (s) => s.x + s.width / 2;
  const left = Math.min(...seats.map((s) => s.x)),
    right = Math.max(...seats.map((s) => s.x + s.width));
  const y = (i) => seats.find((s) => s.index === i).y;
  const last = map.rows.length - 1;
  const scale = (profile.geometry.run * last) / (y(last) - y(0));
  return new Map(
    seats.map((s) => [
      s,
      eyeView(profile, s.index, (mid(s) - (left + right) / 2) * scale),
    ]),
  );
}

export const viewModes = [
  ["overall", "Overall"],
  ["size", "Screen size"],
  ["neck", "Neck comfort"],
  ["center", "Centered"],
];

// The one thing most worth knowing about a seat, in plain words.
export function viewReason({ scores, span, top, side }) {
  const hand = side < 0 ? "left" : "right";
  const off = Math.abs(side);
  const issues = [
    [100 - scores.neck, top > 42 ? "You’ll look up a long way" : "You’ll look up a bit"],
    [100 - scores.center, (off > 15 ? "Far to the " : "Slightly to the ") + hand],
    [
      (100 - scores.size) * 0.3,
      span > 70 ? "Very close, the screen fills your view" : "The screen looks a little smaller",
    ],
  ]
    .filter(([n]) => n >= 8)
    .sort((a, b) => b[0] - a[0])
    .map(([, text], i) => (i ? text[0].toLowerCase() + text.slice(1) : text));
  return issues.length
    ? issues.slice(0, 2).join(", ") + "."
    : "Big picture, comfortable and centered.";
}
