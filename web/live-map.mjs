// Preserve the provider's drawing coordinates and use its own adjacency links
// when present. A pair of consecutive seat numbers can straddle an aisle.
export function normalizeMap(id, data, checked) {
  const seats = data.seats;
  if (!seats?.length)
    return {
      id,
      unavailable: true,
      ...(data.soldOut ? { soldOut: true } : {}),
      checked,
    };
  const { backgroundSvg } = data;
  let {
    backgroundWidth: width,
    backgroundHeight: height,
    mapOffsetX: dx,
    mapOffsetY: dy,
  } = data;
  if (!backgroundSvg) {
    const x = Math.min(...seats.map((s) => s.x)),
      y = Math.min(...seats.map((s) => s.y));
    const w = Math.max(...seats.map((s) => s.x + s.width)) - x,
      h = Math.max(...seats.map((s) => s.y + s.height)) - y;
    const avg = (f) => seats.reduce((n, s) => n + s[f], 0) / seats.length;
    const pad = Math.max(
      8,
      1.75 * Math.max(avg("width"), avg("height")),
      Math.min(w, h) * 0.035,
    );
    width = w + pad * 2;
    height = h + pad * 2;
    dx = pad - x;
    dy = pad - y;
  }
  const layout = {
    width,
    height,
    seats: seats.map(
      ({ id, type, status, x, y, width, height, row, column }) => ({
        id,
        type,
        status,
        x: x + dx,
        y: y + dy,
        width,
        height,
        row,
        column,
      }),
    ),
  };
  if (backgroundSvg) layout.backgroundSvg = backgroundSvg;
  // Some rooms only link their wheelchair and companion seats. Those links say
  // nothing about the rest, so trust them only when most seats have one.
  const links =
    seats.filter((s) => s.leftNeighbor || s.rightNeighbor).length * 2 >
    seats.length;
  const touches = (a, b) =>
    b.column === a.column + 1 &&
    (links
      ? a.leftNeighbor === b.id ||
        a.rightNeighbor === b.id ||
        b.leftNeighbor === a.id ||
        b.rightNeighbor === a.id
      : Math.abs(a.x - b.x) <= 1.65 * Math.max(a.width, b.width));
  const rows = new Map(),
    runs = [];
  for (const seat of seats) {
    if (seat.status !== "A") continue;
    if (!rows.has(seat.row)) rows.set(seat.row, []);
    rows.get(seat.row).push(seat);
  }
  for (const row of rows.values()) {
    row.sort((a, b) => a.column - b.column);
    row.forEach((s, i) => {
      if (!i || !touches(row[i - 1], s)) runs.push([]);
      runs.at(-1).push(s.id);
    });
  }
  const pairs = links && pairedRuns(seats, touches);
  return {
    id,
    layout,
    runs,
    ...(pairs ? { pairs } : {}),
    checked,
    room: data.auditoriumId ?? null,
  };
}
// Many recliners come in twos with a narrow gap before the next two. A bigger
// group still sits side by side there, so join pairs up to a real aisle.
function pairedRuns(seats, touches) {
  const rows = new Map();
  for (const s of seats) {
    if (!rows.has(s.row)) rows.set(s.row, []);
    rows.get(s.row).push(s);
  }
  const runs = [];
  let paired = 0;
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    const linked = row.map((s, i) => {
      const prev = row[i - 1];
      return !!prev && (touches(prev, s) || touches(s, prev));
    });
    let last;
    row.forEach((s, i) => {
      if (linked[i] && !linked[i - 1] && !linked[i + 1]) paired += 2;
      if (s.status !== "A") return (last = null);
      const near =
        last &&
        (linked[i] || s.x - last.x <= 1.9 * Math.max(s.width, last.width));
      if (!near) runs.push([]);
      runs.at(-1).push(s.id);
      last = s;
    });
  }
  return paired > seats.length * 0.6 ? runs : null;
}
export async function loadMaps(ids, refresh, signal, receive) {
  const queue = ids.values();
  async function slot() {
    for (const id of queue) {
      signal.throwIfAborted();
      let map;
      try {
        const response = await fetch(
          "/api/map?id=" +
            encodeURIComponent(id) +
            (refresh ? "&refresh=1" : ""),
          // One request that hangs must not hold up the rest.
          { signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) },
        );
        if (!response.ok) throw Error();
        map = normalizeMap(
          id,
          await response.json(),
          Math.floor(+response.headers.get("X-Checked") / 1000),
        );
      } catch (e) {
        signal.throwIfAborted();
        map = { id, failed: true };
      }
      receive(map);
    }
  }
  await Promise.all(Array.from({ length: Math.min(ids.length, 6) }, slot));
}

// How many seats are open, in words. Wheelchair and companion seats are
// counted out because they aren't for everyone.
export function openSeats(seats) {
  const open = seats.filter((s) => s.status === "A");
  if (!open.length) return "No seats are open right now.";
  const access = open.filter((s) =>
    ["wheelchair", "companion"].includes(s.type),
  ).length;
  return (
    `${open.length} of ${seats.length} seats ${open.length === 1 ? "is" : "are"} open` +
    (access ? `, including ${access} wheelchair or companion` : "") +
    "."
  );
}
