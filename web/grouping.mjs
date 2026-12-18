export const arrangements = {
  aligned: "Directly behind",
  diagonal: "Diagonally nearby",
  aisle: "Across an aisle",
  gap: "Seats in between",
  separate: "Separate seats",
};
export function flexibility(value = {}) {
  const n = (v) => ([1, 2, 3].includes(v) ? v : 1);
  if (value?.separate === true)
    return {
      aligned: false,
      diagonal: false,
      aisle: false,
      gap: false,
      separate: true,
      rows: 1,
      spaces: 1,
      minBlock: 1,
    };
  return {
    separate: false,
    aligned: value?.aligned === true,
    diagonal: value?.diagonal === true,
    aisle: value?.aisle === true,
    gap: value?.gap === true,
    rows: n(value?.rows),
    spaces: n(value?.spaces),
    minBlock: n(value?.minBlock),
  };
}
export function flexible(f, party) {
  return (
    party >= 2 &&
    Object.keys(arrangements).some((k) => f?.[k]) &&
    party >= 2 * f.minBlock
  );
}
export function placementName(g) {
  if (g.blocks) return g.blocks.map((b) => b.length).join(" + ") + " seating";
  if (!g.split)
    return g.group.length === 1
      ? "Single seat"
      : g.pairs
        ? "Side by side in pairs"
        : "Side by side";
  if (g.kind === "gap")
    return g.distance + " seat" + (g.distance === 1 ? "" : "s") + " between";
  return (
    arrangements[g.kind] +
    (g.distance > 1 ? " · " + g.distance + " rows apart" : "")
  );
}
export function groupLabel({ group, split, kind, blocks }) {
  if (blocks)
    return blocks.map((b) => b.map((s) => s.id).join(", ")).join(" + ");
  if (kind === "separate") return group.map((s) => s.id).join(", ");
  const block = (seats) =>
    seats.length === 1 ? seats[0].id : seats[0].id + "–" + seats.at(-1).id;
  if (split)
    return block(group.slice(0, split)) + " + " + block(group.slice(split));
  return group.length === 2 ? group.map((s) => s.id).join(" + ") : block(group);
}

const midpoint = (s) => s.x + s.width / 2;
const median = (values) =>
  values.sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)];
const geometry = new WeakMap();
function measurements(map) {
  if (geometry.has(map)) return geometry.get(map);
  const rows = [];
  for (const s of map.layout.seats) (rows[s.index] ??= []).push(s);
  const order = new Map();
  const y = rows.map((row) => {
    row.sort((a, b) => midpoint(a) - midpoint(b));
    row.forEach((s, i) => order.set(s, i));
    return median(row.map((s) => s.y + s.height / 2));
  });
  const rowPitch = median(
    y
      .slice(1)
      .map((v, i) => Math.abs(v - y[i]))
      .filter((v) => v > 0),
  );
  const result = { rows, order, y, rowPitch };
  geometry.set(map, result);
  return result;
}
function sameRow(a, b, f, layout) {
  const i = layout.order.get(a),
    j = layout.order.get(b),
    gap = j - i - 1;
  if (gap < 0) return;
  const width = (a.width + b.width) / 2,
    span = (midpoint(b) - midpoint(a)) / width;
  // A blank stretch of map can indicate an aisle. Never count a listed seat as an aisle.
  if (gap === 0 && f.aisle && a.aisle && b.aisle && span > 1.65 && span <= 3.8)
    return { kind: "aisle", closeness: Math.round(88 - 2 * span) };
  if (!f.gap || gap < 1 || gap > f.spaces) return;
  const row = layout.rows[a.index];
  for (let k = i; k < j; k++) {
    const left = row[k],
      right = row[k + 1];
    if (
      Math.abs(left.column - right.column) !== 1 ||
      midpoint(right) - midpoint(left) >
        1.65 * Math.max(left.width, right.width)
    )
      return;
  }
  return { kind: "gap", distance: gap, closeness: 75 - 7 * (gap - 1) };
}
function acrossRows(a, b, distance, f) {
  const width = (a[0].width + b[0].width) / 2;
  const shift =
    Math.abs(
      midpoint(a[0]) + midpoint(a.at(-1)) - midpoint(b[0]) - midpoint(b.at(-1)),
    ) /
    (2 * width);
  // With unequal halves, align the smaller block within the larger one's span.
  const extra =
    Math.abs(
      midpoint(a.at(-1)) -
        midpoint(a[0]) -
        (midpoint(b.at(-1)) - midpoint(b[0])),
    ) /
    (2 * width);
  const offset = Math.max(0, shift - extra);
  if (offset <= 0.55 && f.aligned)
    return { kind: "aligned", distance, closeness: 94 - 6 * (distance - 1) };
  if (offset > 0.55 && offset <= 1.65 && f.diagonal)
    return { kind: "diagonal", distance, closeness: 88 - 6 * (distance - 1) };
}

// Two people share one pair of recliners. A bigger group can span several.
export const runsFor = (map, size) =>
  (size > 2 && map.pairs) || map.runs;

// Build windows strictly inside provider-confirmed connected runs. Index by
// length and row so a split only checks nearby complementary windows.
export function* arrangementsFor(map, party, settings) {
  const f = flexibility(settings);
  const split = !f.separate && flexible(f, party);
  const windows = new Map();
  const pairs = party > 2 && !!map.pairs;
  for (const ids of runsFor(map, party)) {
    const seats = ids.map((id) => map.byId.get(id));
    for (let i = 0; i <= seats.length - party; i++)
      yield {
        group: seats.slice(i, i + party),
        closeness: 100,
        split: 0,
        kind: "together",
        ...(pairs ? { pairs } : {}),
      };
    if (!split) continue;
    if (seats.length > 1 && seats[0].x > seats.at(-1).x) seats.reverse();
    for (
      let n = f.minBlock;
      n <= party - f.minBlock && n <= seats.length;
      n++
    ) {
      if (!windows.has(n)) windows.set(n, new Map());
      const rows = windows.get(n);
      for (let i = 0; i <= seats.length - n; i++) {
        const first = seats[i];
        if (!rows.has(first.index)) rows.set(first.index, []);
        rows.get(first.index).push(seats.slice(i, i + n));
      }
    }
  }
  if (!split) return;
  const layout = measurements(map);
  for (const [n, byRow] of windows) {
    const other = windows.get(party - n);
    if (!other) continue;
    for (const [row, left] of byRow) {
      const first = f.aisle || f.gap ? 0 : 1,
        last = f.aligned || f.diagonal ? f.rows : 0;
      for (let d = first; d <= last; d++) {
        const right = other.get(row + d);
        if (!right) continue;
        if (d) {
          const dy = Math.abs(layout.y[row + d] - layout.y[row]);
          if (
            !(dy > 0 && dy <= layout.rowPitch * (d + 0.7)) ||
            dy > left[0][0].height * 4 * d
          )
            continue;
        }
        for (const a of left)
          for (const b of right) {
            const placement = d
              ? acrossRows(a, b, d, f)
              : sameRow(a.at(-1), b[0], f, layout);
            if (placement) yield { ...placement, group: a.concat(b), split: n };
          }
      }
    }
  }
}
