import { groupLabel, placementName } from "./grouping.mjs";
import { roomScore } from "./ranking.mjs?v=5";

// Keep the cards in the order the person actually saw, even if another batch
// finishes while they type. Only compact facts go to the assistant.
export function shortlist(rows, displayed = []) {
  const current = new Map(rows.map((r) => [r.id, r]));
  const visible = displayed.map((id) => current.get(id)).filter(Boolean);
  const cards = visible.length ? visible.slice(0, 12) : rows.slice(0, 3);
  const sample = new Set(cards);
  const best = new Map();
  for (const r of rows) {
    const metrics = {
      match: r.score,
      seatQuality: r.seat,
      room: r.room,
      leastUnavailable: -r.busy,
      earliest: r.date + r.time,
    };
    if (Number.isFinite(r.miles)) metrics.closest = -r.miles;
    for (const [name, value] of Object.entries(metrics)) {
      const last = best.get(name);
      if (
        !last ||
        (name === "earliest" ? value < last.value : value > last.value)
      )
        best.set(name, { value, row: r });
    }
  }
  for (const { row } of best.values()) sample.add(row);
  const choices = [...sample];
  const matches = choices.map((r, i) => ({
    number: i + 1,
    shown: i < cards.length,
    bestFor: [...best].filter(([, v]) => v.row === r).map(([k]) => k),
    theater: r.name,
    date: r.date,
    time: r.displayTime,
    location: r.area || r.miles + " mi",
    formats: r.formats || [r.format],
    recliners: roomScore(r).recliner ? "listed" : "unconfirmed",
    seats: groupLabel(r),
    layout: placementName(r),
    match: Math.round(r.score),
    seatScore: r.seat,
    roomScore: r.room,
    unavailablePercent: Math.round(r.busy),
    available: r.map.layout.seats.filter((s) => s.status === "A").length,
    capacity: r.map.layout.seats.length,
    ...(r.reasons?.length ? { tradeoffs: r.reasons } : {}),
  }));
  return { choices, matches };
}

export function referencedMatches(numbers, choices) {
  if (!Array.isArray(numbers)) return [];
  return [...new Set(numbers)]
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= choices.length)
    .slice(0, 3)
    .map((n) => choices[n - 1]);
}

// Short confirmations only apply to a concrete proposal from the last turn.
// “Yes, but …” still needs interpretation.
export function shortcut(text, { suggestion, undo, more }) {
  const phrase = text
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .trim();
  if (
    suggestion &&
    /^(yes|yep|yeah|sure|ok|okay|go ahead|do it|sounds good|yes please|yup)$/.test(
      phrase,
    )
  )
    return suggestion;
  if (
    undo &&
    /^(undo|undo that|undo last change|go back|previous search|revert)$/.test(
      phrase,
    )
  )
    return { undo: true };
  if (
    /^(check|load|search|scan) (everything|all( remaining)?( showtimes| times| shows| results)?)$/.test(
      phrase,
    )
  )
    return { all: true, changes: [] };
  if (
    more &&
    /^(check|show|load|find|search) more( showtimes| results| options)?$/.test(
      phrase,
    )
  )
    return { more: true };
}

// A time-only adjustment may reveal another listing. Its map still needs
// checking, so never describe these as available seats.
export function nearbyTime(pool, filters) {
  if (!filters.strictTime) return;
  const show = pool.find((s) => s.delta > 0 && s.reasons?.length === 1);
  if (!show) return;
  const early = filters.earliest && show.time < filters.earliest;
  if (!early && (!filters.latest || show.time <= filters.latest)) return;
  return {
    show,
    suggestion: {
      text:
        (early ? "Start at " : "Include starts through ") + show.displayTime,
      changes: [
        { field: early ? "earliest" : "latest", value: show.time },
        { field: "strictTime", value: "true" },
      ],
    },
  };
}
