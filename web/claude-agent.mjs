// Claude works through one chat message as a short tool loop. The Worker keeps
// the key, instructions and tool list; the browser runs each tool against the
// listings and seat maps it already loads, then sends the results back.
import { plan, investigator } from "./seat-agent.mjs";
import { validateListing } from "./quick-search.mjs";
import { attributes } from "./experience.mjs";
import { groupLabel, placementName } from "./grouping.mjs";

export const maxSteps = 8;
const pageSize = 80;
const maxChecks = 12;
const maxMaps = 4;
const maxResult = 29000;

// Each step resends the whole conversation for this message, unchanged, so
// Claude's thinking stays valid. Ends at show_results, a plain-text answer,
// or the step limit.
export async function runTurn({
  request,
  opening,
  tools,
  signal,
  onStep,
  steps = maxSteps,
}) {
  const messages = [{ role: "user", content: opening }];
  let searched = false;
  for (let step = 0; step < steps; step++) {
    const { content = [] } = await request({ messages }, signal);
    signal?.throwIfAborted();
    const said = content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    const finish = content.find(
      (b) => b.type === "tool_use" && b.name === "show_results",
    );
    if (finish)
      return {
        reply: String(finish.input?.reply || said).trim(),
        picks: Array.isArray(finish.input?.picks) ? finish.input.picks : [],
        searched,
      };
    const uses = content.filter((b) => b.type === "tool_use");
    if (!uses.length) return { reply: said, picks: [], searched };
    messages.push({ role: "assistant", content });
    const last = step >= steps - 2;
    const results = [];
    for (const use of uses) {
      onStep?.(use.name, use.input ?? {});
      let output,
        failed = false;
      try {
        if (!Object.hasOwn(tools, use.name)) throw Error("Unknown tool.");
        output = await tools[use.name](use.input ?? {}, signal);
        if (use.name === "check_seats") searched = true;
      } catch (e) {
        signal?.throwIfAborted();
        output = e?.message || "That didn’t work. Try different values.";
        failed = true;
      }
      output = String(output).slice(0, maxResult);
      if (last)
        output +=
          "\nStep limit reached: call show_results now with the best options so far.";
      results.push({
        type: "tool_result",
        tool_use_id: use.id,
        content: output,
        ...(failed ? { is_error: true } : {}),
      });
    }
    messages.push({ role: "user", content: results });
  }
  return { reply: "", picks: [], searched, exhausted: true };
}

export function opening({ context, history = [], text }) {
  const chat = history.map((t) => t.role + ": " + t.text).join("\n");
  return (
    "<context>\n" +
    JSON.stringify(context).slice(0, 14000) +
    "\n</context>\n" +
    (chat ? "<recent_chat>\n" + chat.slice(0, 2500) + "\n</recent_chat>\n" : "") +
    "<request>\n" +
    text +
    "\n</request>"
  );
}

const normalize = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function when(show) {
  const day = new Date(show.date + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return day + ", " + show.displayTime;
}

// Formats, certifications and seating type, as the experience picker sees them.
export function features(show) {
  return [...attributes(show)].join(" · ") || show.format || "Standard";
}

function position(seats) {
  const avg = (k) => seats.reduce((n, s) => n + s[k], 0) / seats.length;
  const depth = avg("depth"),
    offset = avg("offset");
  return [
    offset < 0.36 ? "left" : offset > 0.64 ? "right" : "center",
    depth < 0.34 ? "front" : depth < 0.67 ? "middle" : "back",
  ].join(" ");
}

export function describeOption(map, group) {
  const seats = group.blocks ? group.blocks.flat() : group.group;
  const rows = [
    ...new Set(seats.map((s) => map.rows?.[s.index]?.label ?? String(s.row))),
  ];
  return [
    groupLabel(group),
    placementName(group),
    (rows.length > 1 ? "rows " : "row ") +
      rows.join(", ") +
      " of " +
      (map.rows?.length ?? "?"),
    position(seats),
    seats.some((s) => s.aisle) ? "aisle seat" : "",
    "view " + Math.round(group.seat),
    "match " + Math.round(group.score),
  ]
    .filter(Boolean)
    .join(" · ");
}

// One line per row, screen first. o open, x taken, w open accessible seat.
// A space marks a gap wide enough to be an aisle.
export function rowMap(map) {
  const rows = [];
  for (const s of map.layout.seats) (rows[s.index] ??= []).push(s);
  return rows
    .map((row, i) => {
      if (!row) return "";
      row.sort((a, b) => a.x - b.x);
      let line = "";
      row.forEach((s, j) => {
        const prev = row[j - 1];
        if (prev && s.x - prev.x > 1.65 * Math.max(s.width, prev.width))
          line += " ";
        line += s.status !== "A" ? "x" : s.accessible ? "w" : "o";
      });
      const label = map.rows?.[i]?.label ?? String(row[0].row);
      return label.padEnd(3) + line;
    })
    .filter(Boolean)
    .join("\n");
}

// Short IDs keep tool results compact and stay valid for the whole chat, so
// a later message can refer to a card shown earlier.
export function createTools({ read, today, brand, listings, examine }) {
  let ids, shows, options, counts, base, pool;
  function reset() {
    ids = new Map();
    shows = new Map();
    options = new Map();
    counts = new Map();
    base = null;
    pool = [];
  }
  reset();
  const key = (show) => {
    if (!ids.has(show.id)) {
      const k = "s" + (ids.size + 1);
      ids.set(show.id, k);
      shows.set(k, show);
    }
    return ids.get(show.id);
  };
  function register(show, group) {
    for (const [k, o] of options)
      if (o.id === show.id && o.group === group) return k;
    const n = (counts.get(show.id) ?? 0) + 1;
    counts.set(show.id, n);
    const k = key(show) + "." + n;
    options.set(k, { id: show.id, group });
    return k;
  }

  async function find_showtimes(input, signal) {
    const changes = [];
    for (const field of ["start", "end", "zip"])
      if (typeof input[field] === "string" && input[field].trim())
        changes.push({ field, value: input[field].trim() });
    if (Number.isInteger(input.radius))
      changes.push({ field: "radius", value: String(input.radius) });
    if (Array.isArray(input.areas) && input.areas.length)
      changes.push({ field: "areas", value: input.areas.join("|") });
    const draft = plan(base ?? read(), changes, today);
    const catalog = await listings(draft, signal);
    signal?.throwIfAborted();
    const where = draft.areas.length
      ? draft.areas.join(", ")
      : draft.zip + " within " + draft.radius + " mi";
    const dates =
      draft.start === draft.end ? draft.start : draft.start + " to " + draft.end;
    if (!catalog.length) {
      base = draft;
      return "No reserved-seat listings in " + where + " for " + dates + ".";
    }
    if (!String(input.movie ?? "").trim()) {
      base = draft;
      const counts = new Map();
      for (const s of catalog)
        counts.set(s.movieTitle, (counts.get(s.movieTitle) ?? 0) + 1);
      return (
        "Titles playing in " +
        where +
        ", " +
        dates +
        " (showtimes):\n" +
        [...counts]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 60)
          .map(([t, n]) => t + " (" + n + ")")
          .join("\n")
      );
    }
    const { movie } = validateListing(
      { ...draft, movie: String(input.movie), brands: [], theaters: [], picks: [] },
      catalog,
      brand,
    );
    base = { ...draft, movie };
    const theater = normalize(input.theater ?? "");
    pool = catalog
      .filter(
        (s) =>
          s.movieTitle === movie && (!theater || normalize(s.name).includes(theater)),
      )
      .sort(
        (a, b) =>
          (a.date + a.time).localeCompare(b.date + b.time) ||
          a.name.localeCompare(b.name),
      );
    if (!pool.length) return "No " + movie + " showtimes at a theater matching “" + input.theater + "”.";
    const offset = Number.isInteger(input.offset)
      ? Math.max(0, Math.min(input.offset, pool.length - 1))
      : 0;
    const page = pool.slice(offset, offset + pageSize);
    const venues = [...new Set(page.map((s) => s.name))];
    const venue = new Map(venues.map((n, i) => [n, "T" + (i + 1)]));
    const theaters = venues.map((name) => {
      const s = page.find((x) => x.name === name);
      return [
        venue.get(name),
        name,
        s.area || (Number.isFinite(s.miles) ? s.miles + " mi" : ""),
        Number.isFinite(s.lat) ? s.lat.toFixed(3) + "," + s.lon.toFixed(3) : "",
      ]
        .filter(Boolean)
        .join(" · ");
    });
    const lines = page.map((s) =>
      [key(s), venue.get(s.name), when(s), features(s)].join(" · "),
    );
    const next = offset + page.length;
    return [
      movie + " · " + where + " · " + dates,
      "Showtimes " + (offset + 1) + "–" + next + " of " + pool.length + ".",
      "Theaters:",
      ...theaters,
      "Showtimes:",
      ...lines,
      next < pool.length ? "More: offset " + next : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  async function check_seats(input, signal) {
    const list = [...new Set(Array.isArray(input.showtimes) ? input.showtimes : [])];
    if (!list.length) throw Error("Pass showtime IDs from find_showtimes.");
    if (list.length > maxChecks)
      throw Error("Check at most " + maxChecks + " showtimes at once.");
    const unknown = list.filter((k) => !shows.has(k));
    if (unknown.length)
      throw Error("Unknown showtime IDs: " + unknown.join(", ") + ". Call find_showtimes first.");
    const chosen = list.map((k) => shows.get(k));
    const movie = chosen[0].movieTitle;
    if (chosen.some((s) => s.movieTitle !== movie))
      throw Error("Check one movie at a time.");
    const changes = [];
    const set = (field, value) => changes.push({ field, value: String(value) });
    if (Number.isInteger(input.party)) set("party", input.party);
    if (typeof input.zone === "string") set("zone", input.zone);
    if (Array.isArray(input.layouts)) set("layouts", input.layouts.join("|"));
    if (typeof input.blocks === "string") set("blocks", input.blocks.trim());
    if (Number.isInteger(input.skip_front_rows)) set("skip", input.skip_front_rows);
    for (const [name, field] of [
      ["avoid_accessible", "access"],
      ["no_taken_neighbors", "sides"],
      ["no_taken_in_front", "front"],
      ["no_taken_behind", "behind"],
    ])
      if (typeof input[name] === "boolean") set(field, input[name]);
    // Seating can change on its own; a party change otherwise clears blocks.
    const current = { ...(base ?? read()), movie };
    const draft = plan(current, changes, today);
    base = draft;
    // Claude has already chosen the showtimes. Keep only seating rules so the
    // engine never hides a showing it was asked to check.
    const rules = {
      ...draft,
      brands: [],
      theaters: [],
      picks: [],
      excluded: [],
      bounds: "",
      heated: false,
      strictTime: false,
      crowd: 100,
      minSeat: 0,
      minRoom: 0,
    };
    // The rest of the listing stays queued for "Check more showtimes".
    const picked = new Set(chosen.map((s) => s.id));
    const scope = [
      ...chosen,
      ...pool.filter((s) => s.movieTitle === movie && !picked.has(s.id)),
    ];
    const engine = investigator(rules, scope, brand);
    const checked = await examine(engine, chosen, signal);
    signal?.throwIfAborted();
    const maps = input.show_map === true;
    return chosen
      .map((show, i) => {
        const { map, result } = checked.get(show.id) ?? {};
        const head = [key(show), show.name, when(show), features(show)].join(" · ");
        if (!map?.layout)
          return head + "\n  " + (map?.unavailable ? "No seat map for this showing." : "Seat map didn’t load.");
        const seats = map.layout.seats;
        const open = seats.filter((s) => s.status === "A").length;
        const lines = [
          head,
          "  " +
            seats.length +
            " seats, " +
            Math.round(map.busy) +
            "% unavailable (" +
            open +
            " open)" +
            (map.optics ? ". View scores use this room's measured geometry." : "."),
        ];
        const groups = result?.groups?.slice(0, 3) ?? [];
        if (!groups.length) lines.push("  No option fits these seating rules.");
        for (const g of groups)
          lines.push("  " + register(show, g) + ": " + describeOption(map, g));
        if (maps && i < maxMaps)
          lines.push(
            "  Map, screen at top (o open, x taken, w accessible, space = aisle):",
            ...rowMap(map)
              .split("\n")
              .map((l) => "    " + l),
          );
        return lines.join("\n");
      })
      .join("\n");
  }

  return {
    tools: { find_showtimes, check_seats },
    reset,
    option: (k) => options.get(k),
    // Give a card already on screen a stable ID for follow-up questions.
    label(row) {
      const group = row.picked ?? row.groups?.[0];
      return group ? register(row, group) : key(row);
    },
  };
}
