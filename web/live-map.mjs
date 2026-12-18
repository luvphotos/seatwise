// Preserve the provider's drawing coordinates and use its own adjacency links
// when present. A pair of consecutive seat numbers can straddle an aisle.
export function normalizeMap(id, data, checked) {
  const seats = data.seats;
  if (!seats?.length) return { id, unavailable: true, checked };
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
  const links = seats.some((s) => s.leftNeighbor || s.rightNeighbor);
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
  return { id, layout, runs, checked, room: data.auditoriumId ?? null };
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
          { signal },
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
