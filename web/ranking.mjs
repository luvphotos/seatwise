import { arrangementsFor } from "./grouping.mjs";
import { rowProfile, scoreSeats } from "./auditoriums.mjs?v=2";
// Position is relative to the actual seat footprint, excluding margins in the artwork.
export function prepare(map) {
  const seats = map.layout.seats;
  const rows = [...new Set(seats.map((s) => s.row))].sort((a, b) => a - b);
  const left = Math.min(...seats.map((s) => s.x)),
    right = Math.max(...seats.map((s) => s.x + s.width));
  const lines = rows.map((r) =>
    seats.filter((s) => s.row === r).sort((a, b) => a.x - b.x),
  );
  const blocked = (s, row) =>
    row?.some(
      (n) =>
        Math.abs(s.x + s.width / 2 - n.x - n.width / 2) <
          (s.width + n.width) * 0.3 && n.status !== "A",
    );
  for (const s of seats) {
    const i = rows.indexOf(s.row),
      line = lines[i],
      index = line.indexOf(s);
    s.depth = (i + 0.5) / rows.length;
    s.offset = (s.x + s.width / 2 - left) / (right - left);
    s.index = i;
    s.cell = Math.floor(s.depth * 12) * 16 + Math.floor(s.offset * 16);
    s.accessible = ["companion", "wheelchair"].includes(s.type);
    s.front = blocked(s, lines[i - 1]);
    s.behind = blocked(s, lines[i + 1]);
    const neighbors = [line[index - 1], line[index + 1]].map((n) =>
      n &&
      Math.abs(n.column - s.column) === 1 &&
      Math.abs(n.x - s.x) < 1.6 * s.width
        ? n
        : null,
    );
    s.aisle = neighbors.includes(null);
    s.side = neighbors.some((n) => n && n.status !== "A");
  }
  map.rows = rowProfile(lines);
  scoreSeats(map);
  map.busy =
    (100 * seats.filter((s) => s.status !== "A").length) / seats.length;
  map.byId = new Map(seats.map((s) => [s.id, s]));
  return map;
}

export function roomScore(show) {
  // Only listed amenities count. Unknown features earn no bonus.
  const features =
    (show.formats ?? [show.format]).join(" ") + " " + show.amenities;
  const premium = /IMAX|Dolby Cinema|RPX|XD\b|PRIME|70mm/i.test(features);
  const recliner = /reclin/i.test(features);
  const laser = /laser|Dolby Cinema/i.test(features);
  const sound = /Atmos|Dolby Cinema/i.test(features);
  return {
    recliner,
    premium,
    laser,
    sound,
    value: 50 + 20 * premium + 15 * recliner + 10 * laser + 5 * sound,
  };
}

// Use the same 16 × 12 footprint in the picker and on real seat maps.
export function centerCell(cell, margin = 0) {
  return (
    Math.hypot(
      ((cell % 16) - 7.5) / (4 + margin),
      (Math.floor(cell / 16) - 6) / (3 + margin),
    ) <= 1
  );
}

export function rank(show, map, p) {
  const room = roomScore(show);
  if (
    map.busy > p.crowd ||
    room.value < p.minRoom ||
    (p.recline === "require" && !room.recliner)
  )
    return;
  const custom = p.zone === "custom";
  // Painting only Avoid excludes those cells. Positive marks define the entire allowed area.
  const painted = custom && p.cells.some((value) => value === 1 || value === 2);
  const groups = [];
  for (const placement of arrangementsFor(map, p.party, p.flex)) {
    const { group } = placement;
    const outsideCenter =
      p.zone === "center" && group.some((s) => !centerCell(s.cell));
    if (outsideCenter && !p.allowOffCenter) continue;
    if (p.zone === "nearby" && group.some((s) => !centerCell(s.cell, 1)))
      continue;
    if (
      group.some(
        (s) =>
          s.index < p.skip ||
          (p.access && s.accessible) ||
          (p.sides && s.side) ||
          (p.front && s.front) ||
          (p.behind && s.behind) ||
          (custom && p.cells[s.cell] === 3) ||
          (painted && p.cells[s.cell] !== 1 && p.cells[s.cell] !== 2),
      )
    )
      continue;
    const average = (fn) => group.reduce((n, s) => n + fn(s), 0) / group.length;
    const seat = Math.round(average((s) => s.quality));
    if (seat < p.minSeat) continue;
    let fit = 100;
    if (painted) fit = average((s) => (p.cells[s.cell] === 1 ? 100 : 65));
    if (p.zone === "center" || p.zone === "nearby")
      fit = average((s) =>
        Math.max(0, 100 - 200 * Math.hypot(s.offset - 0.5, s.depth - 0.55)),
      );
    if (p.zone === "back")
      fit = average((s) => Math.max(0, 100 - 200 * Math.abs(s.depth - 0.84)));
    if (p.zone === "aisle") fit = group.some((s) => s.aisle) ? 100 : 0;
    if (p.recline === "prefer" && !room.recliner) fit *= 0.5;
    const factors = [
      seat,
      room.value,
      100 - map.busy,
      Math.max(0, 100 - (100 * show.miles) / p.radius),
      fit,
    ];
    const sum = p.weights.reduce((a, b) => a + b, 0);
    const baseScore = sum
      ? factors.reduce((n, v, j) => n + v * p.weights[j], 0) / sum
      : seat;
    const centerDistance = outsideCenter
      ? average((s) => Math.hypot(s.offset - 0.5, s.depth - 0.55))
      : 0;
    const score = baseScore * (0.7 + 0.003 * placement.closeness);
    groups.push({
      ...placement,
      seat,
      score,
      fit,
      outsideCenter,
      centerDistance,
    });
  }
  // Unlimited separation is an explicit fallback. Score single seats with the
  // same hard constraints, avoiding an exponential search over all subsets.
  if (!groups.length && p.party > 1 && p.flex?.separate === true) {
    const singles = rank(show, map, {
      ...p,
      party: 1,
      flex: null,
      minSeat: 0,
    })?.groups;
    if (!singles || singles.length < p.party) return;
    const selected = singles.slice(0, p.party);
    const average = (field) =>
      selected.reduce((n, g) => n + g[field], 0) / p.party;
    if (Math.round(average("seat")) < p.minSeat) {
      selected.splice(
        0,
        p.party,
        ...singles
          .slice()
          .sort((a, b) => b.seat - a.seat)
          .slice(0, p.party),
      );
    }
    const seat = Math.round(average("seat"));
    if (seat < p.minSeat) return;
    groups.push({
      group: selected.map((g) => g.group[0]),
      split: 1,
      kind: "separate",
      fit: average("fit"),
      seat,
      score: average("score") * 0.85,
      outsideCenter: selected.some((g) => g.outsideCenter),
      centerDistance: average("centerDistance"),
    });
  }
  if (!groups.length) return;
  groups.sort(
    (a, b) =>
      a.centerDistance - b.centerDistance ||
      Number(!!a.split) - Number(!!b.split) ||
      b.score - a.score ||
      b.seat - a.seat,
  );
  return {
    ...show,
    map,
    busy: map.busy,
    room: room.value,
    groups,
    ...groups[0],
  };
}
