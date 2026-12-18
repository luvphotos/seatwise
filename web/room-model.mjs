import { catalog } from "./room-catalog.mjs";

function venueKey(name) {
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
  if (
    !profile?.centers ||
    profile.centers.length !== map.rows.length ||
    map.rows.length !== profile.labels.length
  )
    return null;
  if (!map.rows.every((row, i) => row.label === profile.labels[i])) return null;
  const count = map.layout.seats.length;
  if (count !== profile.seats && count !== profile.observedSeats) return null;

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
