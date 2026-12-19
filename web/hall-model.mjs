import { eyeView } from "./room-model.mjs";

// Lincoln Square 13, Dec 18 chart. Keep positions and access types only.
// The ticketing grid gives relative spacing, not surveyed coordinates.
const counts = [31, 35, 38, 41, 42, 42, 42, 42, 42, 42, 42, 42, 39];
const start = [170.77, 128.9, 64.37, 32.34, 0, 0, 0, 0, 0.71, 0, 0, 0, 27.03];
export function hallSeats(room) {
  const g = room.geometry;
  return counts.flatMap((n, i) => {
    let x = start[i];
    return Array.from({ length: n }, (_, j) => {
      const num = n - j;
      const wheelchair =
        i === 0
          ? [28, 27].includes(num)
          : i === 12 && [28, 27, 20, 19, 12, 11].includes(num);
      const companion = i === 12 && [29, 26, 21, 18, 13, 10].includes(num);
      const id = (wheelchair && i === 12 ? "WC" : room.labels[i]) + num;
      const across = ((x - 663.38) * g.run) / 61.73;
      x +=
        32.343 +
        ((i === 0 && [29, 28, 27].includes(num)) ||
        (i === 12 && [29, 28, 27, 21, 20, 19, 13, 12, 11].includes(num))
          ? 7.5
          : 0);
      return {
        id,
        i,
        x: across,
        y: i * g.run,
        wheelchair,
        companion,
        view: eyeView(room, i, across),
      };
    });
  });
}
// Only overlay an exact room and chart match. An unknown seat is never open.
export function matchChart(room, seats, map) {
  if (
    Number(map.room) !== room.room ||
    map.layout.seats.length !== seats.length
  )
    return null;
  const chart = new Map(map.layout.seats.map((s) => [s.id, s]));
  return seats.every((s) => chart.get(s.id)?.index === s.i) ? chart : null;
}
// The best seats side by side in one row: their positions in `seats`, and how
// good the worst of them is, to compare with another showing.
// Without a chart this only compares views.
export function bestGroup(seats, preference, count = 1, chart) {
  const eligible = (s) =>
    !s.wheelchair && !s.companion && (!chart || chart.get(s.id).status === "A");
  const value = ({ view: { scores, span, side, tilt } }) =>
    (preference === "comfort"
      ? scores.neck - Math.abs(tilt) * 0.3
      : preference === "immersion"
        ? span + scores.neck * 0.45
        : preference === "subtitles"
          ? 100 - Math.abs(span - 57) - Math.abs(tilt)
          : scores.overall) -
    Math.abs(side) * 0.35;
  let best = null,
    high = -Infinity;
  for (let i = 0; i + count <= seats.length; i++) {
    const group = seats.slice(i, i + count),
      row = group[0].i;
    if (!group.every((s) => eligible(s) && s.i === row)) continue;
    if (group.some((s, j) => j && s.x - group[j - 1].x > 0.62)) continue;
    if (
      preference === "aisle" &&
      seats[i - 1]?.i === row &&
      seats[i + count]?.i === row
    )
      continue;
    // A group is only as good as its worst seat.
    const worst = Math.min(...group.map(value));
    if (worst > high) {
      high = worst;
      best = { group: group.map((_, j) => i + j), value: worst };
    }
  }
  return best;
}
