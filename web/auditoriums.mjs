import { catalog } from "./room-catalog.mjs";
import { findRoom, modelRows, seatViews, viewScore } from "./room-model.mjs";

// Match a venue and layout across showings. Neither movie nor availability is
// part of the identity. A remodel or a different auditorium gets a fresh key.
export function roomKey(show, map) {
  const geometry = map.layout.seats
    .map((s) => [s.id, s.row, s.column, s.x, s.y, s.width, s.height])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const text = JSON.stringify(geometry);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return JSON.stringify([
    show.name,
    show.address,
    map.room ?? null,
    geometry.length,
    hash >>> 0,
  ]);
}

export function rowProfile(lines) {
  const centers = lines.map((line) => {
    const ys = line.map((s) => s.y + s.height / 2).sort((a, b) => a - b);
    return ys[Math.floor(ys.length / 2)];
  });
  const span = centers.at(-1) - centers[0];
  const spaced = span > 0 && centers.every((y, i) => !i || y > centers[i - 1]);
  return lines.map((line, i) => {
    // Chart spacing is only a proxy for distance. Fall back to row order
    // when coordinates are unavailable or not aligned with the row numbers.
    const depth = spaced
      ? (0.5 + ((lines.length - 1) * (centers[i] - centers[0])) / span) /
        lines.length
      : (i + 0.5) / lines.length;
    const reference =
      line.find((s) => s.type !== "wheelchair" && s.type !== "companion") ??
      line.find((s) => s.type !== "wheelchair") ??
      line[0];
    const label =
      String(reference.id).match(/^[a-z]+/i)?.[0] || String(line[0].row);
    return { label, depth, capacity: line.length };
  });
}

export const defaultDepth = 0.62;

export function scoreSeats(map, ideal = null) {
  map.ideal =
    !map.optics && Number.isInteger(ideal) && map.rows[ideal] ? ideal : null;
  const target = map.rows[map.ideal]?.depth ?? defaultDepth;
  const views =
    map.optics && map.profile.geometry && seatViews(map.profile, map);
  for (const s of map.layout.seats) {
    if (views) {
      s.view = views.get(s);
      s.quality = s.view.scores.overall;
      continue;
    }
    if (map.optics) {
      s.quality = viewScore(
        map.optics[s.index],
        s.offset,
        map.profile.format === "IMAX",
      );
      continue;
    }
    const distance = Math.hypot(
      s.offset - 0.5,
      map.rows[s.index].depth - target,
    );
    s.quality = Math.max(0, Math.round(100 - 96 * distance));
  }
  // A changed profile invalidates the cached group ranking for this map.
  delete map.preferences;
}

export function openAuditoriums() {
  const profiles = new Map();
  let db,
    records = catalog;
  // Keep private layout settings in the original store. The catalog has a
  // separate versioned seed, also usable when storage is blocked or offline.
  const ready = new Promise((resolve) => {
    const open = indexedDB.open("seatwise-auditoriums", 3);
    open.onupgradeneeded = () => {
      const database = open.result;
      if (!database.objectStoreNames.contains("rooms"))
        database.createObjectStore("rooms", { keyPath: "key" });
      // Replace room models saved by an earlier version.
      if (database.objectStoreNames.contains("catalog"))
        database.deleteObjectStore("catalog");
      const store = database.createObjectStore("catalog", { keyPath: "key" });
      for (const room of catalog)
        store.put({
          ...room,
          key: room.venue + " / " + (room.room ?? room.format),
        });
    };
    open.onblocked = open.onerror = () => resolve();
    open.onsuccess = () => {
      db = open.result;
      db.onversionchange = () => db.close();
      const tx = db.transaction(["rooms", "catalog"]);
      const read = tx.objectStore("rooms").getAll();
      const models = tx.objectStore("catalog").getAll();
      tx.onabort = () => resolve();
      tx.oncomplete = () => {
        for (const item of read.result) profiles.set(item.key, item);
        if (models.result.length === catalog.length) records = models.result;
        resolve();
      };
    };
  }).catch(() => {
    /* Storage restrictions shouldn't block a search. */
  });
  return {
    ready,
    apply(show, map) {
      map.roomKey = roomKey(show, map);
      map.profile = findRoom(show, map, records);
      map.optics = modelRows(map.profile, map);
      const profile = profiles.get(map.roomKey);
      if (map.optics || profile) scoreSeats(map, profile?.ideal);
    },
    async save(show, map, ideal) {
      const profile = {
        key: map.roomKey,
        theater: show.name,
        room: map.room ?? null,
        rows: map.rows,
        ideal,
      };
      profiles.set(profile.key, profile);
      if (!db) return false;
      return new Promise((resolve) => {
        const tx = db.transaction("rooms", "readwrite");
        tx.oncomplete = () => resolve(true);
        tx.onabort = () => resolve(false);
        tx.objectStore("rooms").put(profile);
      }).catch(() => false);
    },
  };
}
