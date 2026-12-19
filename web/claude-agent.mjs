// Claude works through one chat message as a short tool loop. The Worker keeps
// the key, instructions and tool list; the browser runs each tool against the
// listings and seat maps it already loads, then sends the results back.
import { draftNote, draftReply } from "./reply-stream.mjs";
import { clock, combine, spread } from "./ai-filters.mjs";
import { everyShowtime, plan, investigator } from "./seat-agent.mjs";
import { attributes, categories, experienceAllowed } from "./experience.mjs";
import { dateRange, hasOpenCaptions } from "./listings.mjs";
import { roomScore } from "./ranking.mjs?v=5";
import { groupLabel, placementName, runsFor } from "./grouping.mjs";

export const maxSteps = 8;
const pageSize = 120;
const maxChecks = 12;
const maxMaps = 6;
const radii = [2, 5, 10, 15, 25, 50, 100];
const maxResult = 29000;

// Each step resends the whole conversation for this message, unchanged, so
// Claude's thinking stays valid. Ends at show_results, a plain-text answer,
// or the step limit.
function passes(verify, picks) {
  try {
    verify?.(picks);
    return true;
  } catch {
    return false;
  }
}
export async function runTurn({
  request,
  opening,
  tools,
  signal,
  onStep,
  onReply,
  onNote,
  verify,
  steps = maxSteps,
}) {
  const messages = [{ role: "user", content: opening }];
  const made = new Set();
  let searched = false;
  const told = new Set();
  for (let step = 0; step < steps; step++) {
    // Show the reply as Claude writes it, once its picks have been confirmed.
    let json = "",
      confirmed;
    const drafts = new Map();
    const { content = [] } = await request(
      { messages },
      signal,
      (part) => {
        json += part;
        const draft = onReply && confirmed !== false && draftReply(json);
        if (!draft) return;
        confirmed ??= passes(verify, draft.picks);
        if (confirmed && draft.reply) onReply(draft.reply);
      },
      // Notes to the person open each step. Show them as they are written.
      (part, index) => {
        drafts.set(index, (drafts.get(index) ?? "") + part);
        const text = draftNote(drafts.get(index));
        if (text) onNote?.(step + "." + index, text);
      },
    );
    signal?.throwIfAborted();
    const said = content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    const finish = content.find(
      (b) => b.type === "tool_use" && b.name === "show_results",
    );
    const uses = content.filter((b) => b.type === "tool_use");
    if (finish) {
      const picks = Array.isArray(finish.input?.picks) ? finish.input.picks : [];
      // Claude may choose seats straight from the map. If one is taken or the
      // group isn't together, say why and let it choose again.
      let problem;
      try {
        if (step < steps - 1) verify?.(picks);
      } catch (e) {
        problem = e.message;
      }
      if (!problem)
        return {
          reply: String(finish.input?.reply || said).trim(),
          picks,
          searched,
        };
      messages.push(
        { role: "assistant", content },
        {
          role: "user",
          content: uses.map((use) => ({
            type: "tool_result",
            tool_use_id: use.id,
            content:
              use === finish
                ? "Not shown yet. " + problem + " Fix the picks and reply, then call show_results again."
                : "Skipped because show_results was called.",
            is_error: true,
          })),
        },
      );
      continue;
    }
    if (!uses.length) return { reply: said, picks: [], searched };
    messages.push({ role: "assistant", content });
    const notes = content.flatMap((b, i) =>
      b.type === "tool_use" && typeof b.input?.note === "string" && b.input.note.trim()
        ? [[step + "." + i, b.input.note.trim()]]
        : [],
    );
    if (!notes.length && said) notes.push([step + ".text", said]);
    for (const [key, text] of notes) {
      onNote?.(key, told.has(text) ? "" : text);
      told.add(text);
    }
    const last = step >= steps - 2;
    const results = [];
    for (const use of uses) {
      const finished = onStep?.(use.name, use.input ?? {});
      let output,
        failed = false;
      try {
        if (!Object.hasOwn(tools, use.name)) throw Error("Unknown tool.");
        const call =
          use.name + JSON.stringify({ ...use.input, note: undefined });
        if (made.has(call))
          throw Error(
            "You already made this exact call. Read its result above, or change the values.",
          );
        made.add(call);
        output = await tools[use.name](use.input ?? {}, signal);
        if (use.name === "check_seats") searched = true;
      } catch (e) {
        signal?.throwIfAborted();
        output = e?.message || "That didn’t work. Try different values.";
        failed = true;
      }
      output = String(output).slice(0, maxResult);
      if (typeof finished === "function") finished(output, failed);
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
    "<message>\n" +
    text +
    "\n</message>"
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

// Claude can't know how long a film runs. Allow 20 minutes for previews.
export function ends(show) {
  const [, h = 0, m = 0] = /^(?:(\d+)h)? ?(?:(\d+)m)?$/.exec(show.runtime ?? "") ?? [];
  const length = h * 60 + +m;
  if (!length) return "";
  const [hour, minute] = show.time.split(":").map(Number);
  const end = (hour * 60 + minute + length + 20) % 1440;
  return "ends about " + clock(String(Math.floor(end / 60)).padStart(2, "0") + ":" + String(end % 60).padStart(2, "0"));
}

// Formats, certifications and seating type, as the experience picker sees them.
export function features(show) {
  return [...attributes(show)].join(" · ") || show.format || "Standard";
}

// Which side of the room, facing the screen. Seat numbers run either way, so
// Claude can't work this out from the IDs.
function side(seat) {
  const x = seat.offset;
  if (x < 0.25) return "left";
  if (x < 0.42) return "center-left";
  if (x <= 0.58) return "center";
  return x <= 0.75 ? "center-right" : "right";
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

// A movie is often listed more than once, such as a fan event or a 3D version.
// Search every version rather than asking which one.
export function titlesLike(text, shows) {
  const plain = (s) => normalize(s.replace(/\(\d{4}\)\s*$/, ""));
  const query = plain(text);
  if (!query) return [];
  const names = [...new Set(shows.map((s) => s.movieTitle))];
  const exact = names.filter((n) => plain(n) === query);
  if (exact.length && query.length < 5) return exact;
  const like = names.filter((n) => (" " + plain(n)).includes(" " + query));
  return like.length > 6 && exact.length ? exact : like.slice(0, 6);
}

// Every movie in some listings with what it is shown in, most showings first.
// Claude needs this to notice that a format belongs to a different movie.
export function lineup(shows, limit = 25) {
  const films = new Map();
  for (const s of shows) {
    const film = films.get(s.movieTitle) ?? { count: 0, kinds: new Set() };
    film.count++;
    for (const k of [...(s.formats ?? [s.format]), ...attributes(s)])
      if (k && k !== "2D" && k !== "Standard") film.kinds.add(k);
    films.set(s.movieTitle, film);
  }
  return [...films]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, limit)
    .map(
      ([title, { count, kinds }]) =>
        title.slice(0, 70) + " (" + count + ": " + ([...kinds].join(", ") || "Standard") + ")",
    );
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
    group.blocks?.length > 1
      ? group.blocks.map((b) => b.length + " at " + position(b)).join(" and ")
      : position(seats),
    seats.some((s) => s.aisle) ? "aisle seat" : "",
    "view " + Math.round(group.seat),
    "match " + Math.round(group.score),
  ]
    .filter(Boolean)
    .join(" · ");
}

// One line per row, screen first: a picture, the open seats by ID, and the
// seat nearest the middle. o open, x taken, w open accessible seat; a space
// marks a gap wide enough to be an aisle. Open ranges are truly adjacent and
// listed left to right with the side they are on.
export function rowMap(map) {
  const rows = [];
  for (const s of map.layout.seats) (rows[s.index] ??= []).push(s);
  const run = new Map();
  (map.pairs ?? map.runs).forEach((ids, i) => ids.forEach((id) => run.set(id, i)));
  return rows
    .map((row, i) => {
      if (!row) return "";
      row.sort((a, b) => a.x - b.x);
      let line = "";
      const open = [];
      row.forEach((s, j) => {
        const prev = row[j - 1];
        if (prev && s.x - prev.x > 1.65 * Math.max(s.width, prev.width))
          line += " ";
        line += s.status !== "A" ? "x" : s.accessible ? "w" : "o";
        if (s.status !== "A" || s.accessible) return;
        const last = open.at(-1);
        if (last?.at(-1) === prev && prev && run.get(prev.id) === run.get(s.id))
          last.push(s);
        else open.push([s]);
      });
      const middle = row.reduce((a, b) =>
        Math.abs(b.offset - 0.5) < Math.abs(a.offset - 0.5) ? b : a,
      );
      const label = map.rows?.[i]?.label ?? String(row[0].row);
      return [
        label.padEnd(3) + line,
        "open " +
          (open
            .map((g) => {
              const [a, b] = [side(g[0]), side(g.at(-1))];
              return (
                g[0].id +
                (g.length > 1 ? "–" + g.at(-1).id : "") +
                " " +
                (a === b ? a : a + " to " + b)
              );
            })
            .join(", ") || "none"),
        "middle " + middle.id + " view " + Math.round(middle.quality),
      ].join(" · ");
    })
    .filter(Boolean)
    .join("\n");
}

// Seats Claude chose itself, such as "E7, E6" or "E7, E6 + F7" for two
// blocks. Every seat must be open and each block must really sit together.
export function chosenSeats(map, show, text, { party, accessible = false }) {
  const byId = new Map(map.layout.seats.map((s) => [s.id.toLowerCase(), s]));
  const where = " at " + show.name + " " + show.displayTime + ".";
  const used = new Set();
  const blocks = text.split("+").map((part) => {
    const seats = part
      .split(/[\s,]+/)
      .filter(Boolean)
      .map((id) => {
        const seat = byId.get(id.toLowerCase());
        if (!seat) throw Error("There is no seat " + id + where);
        if (used.has(seat)) throw Error("Seat " + seat.id + " is listed twice.");
        used.add(seat);
        if (seat.status !== "A") throw Error("Seat " + seat.id + " is taken" + where);
        if (seat.accessible && !accessible)
          throw Error("Seat " + seat.id + " is a wheelchair or companion seat" + where);
        return seat;
      });
    if (!seats.length) throw Error("List the seats in each block.");
    const run = runsFor(map, seats.length).find((ids) => ids.includes(seats[0].id)) ?? [];
    const order = seats.map((s) => run.indexOf(s.id)).sort((a, b) => a - b);
    if (order[0] < 0 || order.some((n, i) => i && n !== order[i - 1] + 1))
      throw Error(
        seats.map((s) => s.id).join(", ") +
          " aren’t all next to each other" +
          where +
          " Use + between separate blocks.",
      );
    return order.map((n) => map.byId.get(run[n]));
  });
  const group = blocks.flat();
  if (group.length !== party)
    throw Error(
      "That is " + group.length + " seats for a party of " + party + where,
    );
  const seat = Math.round(
    group.reduce((n, s) => n + s.quality, 0) / group.length,
  );
  return {
    group,
    ...(blocks.length > 1
      ? { blocks, kind: "blocks", split: blocks[0].length }
      : {
          kind: "together",
          split: 0,
          closeness: 100,
          ...(party > 2 && map.pairs ? { pairs: true } : {}),
        }),
    seat,
    score: seat * 0.75 + roomScore(show).value * 0.15 + (100 - map.busy) * 0.1,
  };
}

// The manual filters as short background facts. Anything left at "no
// preference" is omitted, so it can't be mistaken for a request.
export function hints(f) {
  const facts = {
    movie: f.movie,
    location: f.areas?.length ? f.areas.join(", ") : f.zip + " within " + f.radius + " mi",
    dates: dateRange(f.start, f.end),
    preferredDate: f.preferredDate,
    startTimes:
      f.earliest || f.latest
        ? (f.earliest || "any") + " to " + (f.latest || "any") + (f.strictTime ? "" : ", preferred")
        : "",
    party: f.party,
    seatingArea:
      f.zone === "custom" ? "painted by hand" : f.zone === "anywhere" ? "" : f.zone,
    splitSeating: f.layouts,
    formats: f.picks,
    preferredFormats: f.preferredFormats,
    excludedFormats: f.excluded,
    chains: f.brands,
    theaters: f.theaters,
    heatedSeats: f.heated,
    prefersRecliners: f.recline === "prefer",
    skipFrontRows: +f.skip,
    maxUnavailablePercent: +f.crowd < 100 ? +f.crowd : 0,
    openNeighborsOnly: f.sides,
    openSeatsInFront: f.front,
    openSeatsBehind: f.behind,
    openCaptions: f.hideOpenCaptions === false ? "shown" : "hidden",
  };
  return Object.fromEntries(
    Object.entries(facts).filter(([, v]) => (Array.isArray(v) ? v.length : v)),
  );
}

// Short IDs keep tool results compact and stay valid for the whole chat, so
// a later message can refer to a card shown earlier.
export function createTools({
  read,
  filters = read,
  today,
  brand,
  listings,
  examine,
}) {
  let ids, shows, options, counts, checked, base, pool, titles;
  // `brief` is the search behind the results on screen. `finds` are this
  // message's lookups, and `used` the showtimes Claude went on to check.
  let brief, finds, used, tell;
  // Versions of a movie the person took off the list by hand.
  let dropped;
  // Each chat message searches afresh. IDs and loaded maps carry over.
  function begin(onBrief) {
    pool = new Map();
    titles = new Set();
    finds = [];
    used = new Set();
    tell = onBrief;
  }
  function reset() {
    ids = new Map();
    shows = new Map();
    options = new Map();
    counts = new Map();
    checked = new Map();
    base = brief = null;
    dropped = new Set();
    begin();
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

  // Named tests, so an empty result can say which requirement ruled it out.
  function testsFor({ theaters, avoid = [], earliest, latest, formats, without = [], captions }) {
    const names = theaters.map(normalize);
    const out = avoid.map(normalize).filter(Boolean);
    // A seat type narrows the formats. "IMAX" with "Recliners" needs both.
    const seats = formats.filter((f) => categories.Seating.includes(f));
    const screens = formats.filter((f) => !categories.Seating.includes(f));
    const any = (s, wanted) =>
      !wanted.length || wanted.some((f) => attributes(s).has(f));
    return {
      theater: (s) =>
        !names.length || names.some((n) => normalize(s.name).includes(n)),
      "the theaters left out": (s) =>
        !out.some((n) => normalize(s.name + " " + (s.address ?? "")).includes(n)),
      "start time": (s) =>
        (!earliest || s.time >= earliest) && (!latest || s.time <= latest),
      format: (s) => any(s, screens),
      "seat type": (s) => any(s, seats),
      "the formats left out": (s) => experienceAllowed(s, without),
      captions: (s) =>
        captions === "include" || hasOpenCaptions(s) === (captions === "only"),
    };
  }
  // Every showtime here was chosen on purpose. Keep only the seating rules,
  // so the engine never hides one it was asked to check.
  const seatingOnly = (draft, movies) => ({
    ...draft,
    movies,
    brands: [],
    theaters: [],
    picks: [],
    excluded: [],
    preferredFormats: [],
    bounds: "",
    heated: false,
    strictTime: false,
    crowd: 100,
    minSeat: 0,
    minRoom: 0,
  });
  function seating(current, want) {
    const changes = [];
    const set = (field, value) => changes.push({ field, value: String(value) });
    current = { ...current };
    if (want.party) set("party", want.party);
    if (want.zone === "custom") {
      if (filters().zone !== "custom")
        throw Error("The person hasn’t painted a seating area. Choose another zone.");
      current.zone = "custom";
      current.cells = filters().cells;
    } else set("zone", want.zone);
    // Seating rules come from this search, never from leftover filters.
    set("layouts", want.layouts.join("|"));
    set("blocks", want.blocks);
    set("skip", want.skip);
    set("access", want.access);
    for (const side of ["sides", "front", "behind"])
      set(side, want.open.includes(side));
    return plan(current, changes, today);
  }
  const seatFacts = (want, draft) => ({
    ...want,
    party: draft.party,
    zone: draft.zone,
    layouts: draft.layouts,
    blocks: draft.blocks,
    skip: +draft.skip,
    access: draft.access,
  });

  async function find_showtimes(input, signal) {
    const text = (k) => (typeof input[k] === "string" ? input[k].trim() : "");
    const list = (k) => (Array.isArray(input[k]) ? input[k] : []);
    const changes = [];
    for (const field of ["start", "end"])
      if (text(field)) changes.push({ field, value: text(field) });
    if (list("areas").length)
      changes.push({ field: "areas", value: list("areas").join("|") });
    else {
      if (text("zip")) changes.push({ field: "zip", value: text("zip") });
      if (input.radius > 0 && (text("zip") || !(base ?? read()).areas.length))
        changes.push({
          field: "radius",
          value: String(radii.find((r) => r >= input.radius) ?? radii.at(-1)),
        });
    }
    for (const k of ["earliest", "latest"])
      if (text(k) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(text(k)))
        throw Error("Use 24-hour HH:MM for " + k + ", such as 12:00 or 18:30.");
    const draft = plan(base ?? read(), changes, today);
    const catalog = await listings(draft, signal);
    signal?.throwIfAborted();
    const where = draft.areas.length
      ? draft.areas.join(", ")
      : draft.zip + " within " + draft.radius + " mi";
    const dates =
      dateRange(draft.start, draft.end);
    base = draft;
    const early = text("movie") ? titlesLike(text("movie"), catalog.soon ?? []) : [];
    if (early.length && !titlesLike(text("movie"), catalog).length) {
      const rows = catalog.soon.filter((s) => early.includes(s.movieTitle));
      const days = [...new Set(rows.map((s) => s.date))].sort();
      return [
        early.join(" + ") + " · " + where + " · " + dates,
        rows.length + " showtimes are listed, from " + days[0] + " to " + days.at(-1) +
          ", but tickets aren’t on sale yet. There are no seat maps to check, so tell the person that and answer without picks.",
        "Theaters: " + [...new Set(rows.map((s) => s.name))].join(", "),
        "Formats: " + [...new Set(rows.flatMap((s) => [...attributes(s)]))].join(", "),
        "First showtimes: " +
          rows
            .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
            .slice(0, 12)
            .map((s) => s.name + " " + when(s))
            .join("; "),
      ].join("\n");
    }
    if (!catalog.length)
      return "No reserved-seat listings in " + where + " for " + dates + ".";
    const like = text("movie") ? titlesLike(text("movie"), catalog) : [];
    // Leave those out unless that is the only one asked for.
    const wanted = like.filter((m) => !dropped.has(m));
    const movies = wanted.length ? wanted : like;
    for (const m of movies) dropped.delete(m);
    if (text("movie") && !movies.length)
      throw Error(
        "“" + text("movie") + "” isn’t listed. Playing in " + where + ", " + dates + ": " +
          lineup(catalog, 60).join("; "),
      );
    const movie = movies.join(" + ");
    if (movie) base = { ...draft, movie: movies[0] };
    const captions =
      input.open_captions === "include" || input.open_captions === "only"
        ? input.open_captions
        : filters().hideOpenCaptions === false
          ? "include"
          : "hide";
    base.hideOpenCaptions = captions === "hide";
    const formats = list("formats");
    const want = {
      movies,
      start: draft.start,
      end: draft.end,
      zip: draft.zip,
      radius: draft.radius,
      areas: draft.areas,
      earliest: text("earliest"),
      latest: text("latest"),
      formats,
      theaters: text("theater") ? [text("theater")] : [],
      without: list("exclude_formats"),
      avoid: list("exclude_theaters")
        .filter((t) => typeof t === "string")
        .map((t) => t.trim())
        .filter(Boolean),
      captions,
    };
    const tests = testsFor(want);
    const listed = catalog.filter((s) => !movie || movies.includes(s.movieTitle));
    const passes = (s, skip) =>
      Object.entries(tests).every(([name, test]) => name === skip || test(s));
    const inOrder = (a, b) =>
      (a.date + a.time).localeCompare(b.date + b.time) ||
      a.name.localeCompare(b.name) ||
      a.movieTitle.localeCompare(b.movieTitle);
    const found = listed.filter((s) => passes(s)).sort(inOrder);
    const scope = (movie || "All movies") + " · " + where + " · " + dates;
    const hidden =
      captions === "hide"
        ? listed.filter((s) => passes(s, "captions")).length - found.length
        : 0;
    // What else could meet the request if this movie can't.
    const others = movie
      ? lineup(
          catalog.filter((s) => !movies.includes(s.movieTitle) && passes(s)),
          10,
        )
      : [];
    const instead = others.length && !(input.offset > 0)
      ? (formats.length ? "Other movies that do fit" : "Other movies at these places and times") +
        " (showtimes: formats): " + others.join("; ") + "."
      : "";
    const note = hidden
      ? hidden +
        " open-caption showings left out, because the person hides them."
      : "";
    if (!found.length) {
      const why = Object.keys(tests)
        .map((name) => [name, listed.filter((s) => passes(s, name)).length])
        .filter(([, n]) => n)
        .map(([name, n]) => n + " if you ignore " + name);
      const seen = [...new Set(listed.flatMap((s) => [...attributes(s)]))];
      return [
        scope,
        "None of the " + listed.length + " showtimes fit every requirement.",
        why.length ? "Would fit: " + why.join(", ") + "." : "",
        formats.length ? "Formats listed here: " + seen.join(", ") + "." : "",
        instead,
        note,
      ]
        .filter(Boolean)
        .join("\n");
    }
    for (const s of found) pool.set(s.id, s);
    finds.push({ want, ids: new Set(found.map((s) => s.id)) });
    tell?.({ ...brief, ...want });
    const names = [...new Set(found.map((s) => s.movieTitle))];
    if (!movie && found.length > pageSize) {
      const summary = names
        .map((title) => {
          const rows = found.filter((s) => s.movieTitle === title);
          const kinds = new Set(rows.flatMap((s) => s.formats ?? [s.format]));
          return [rows.length, title + " (" + rows.length + ": " + [...kinds].join(", ") + ")"];
        })
        .sort((a, b) => b[0] - a[0]);
      return [
        scope,
        found.length + " showtimes fit. Titles (showtimes: formats):",
        ...summary.slice(0, 60).map(([, line]) => line),
        "Name a movie, or narrow the dates, times, formats or theater, to list showtimes.",
        note,
      ]
        .filter(Boolean)
        .join("\n");
    }
    const offset = Number.isInteger(input.offset)
      ? Math.max(0, Math.min(input.offset, found.length - 1))
      : 0;
    // A long list starts with showings from every day and theater. In date
    // order the first page would only cover the busy opening days.
    const long = found.length > pageSize;
    const page = (long ? spread(found) : found)
      .slice(offset, offset + pageSize)
      .sort(inOrder);
    const code = (prefix, values) =>
      new Map([...new Set(values)].map((v, i) => [v, prefix + (i + 1)]));
    const venue = code("T", page.map((s) => s.name));
    const film = code("M", page.map((s) => s.movieTitle));
    const theaters = [...venue].map(([name, k]) => {
      const s = page.find((x) => x.name === name);
      return [
        k,
        name,
        s.area || (Number.isFinite(s.miles) ? s.miles + " mi" : ""),
        // City and state, since a radius can reach across water.
        (s.address ?? "").split(",").slice(-2).join(",").trim(),
        Number.isFinite(s.lat) ? s.lat.toFixed(3) + "," + s.lon.toFixed(3) : "",
      ]
        .filter(Boolean)
        .join(" · ");
    });
    const lines = page.map((s) =>
      [
        key(s),
        venue.get(s.name),
        film.size === 1 && movie ? "" : film.get(s.movieTitle),
        when(s),
        ends(s),
        features(s),
        captions !== "hide" && hasOpenCaptions(s) ? "Open captions" : "",
      ]
        .filter(Boolean)
        .join(" · "),
    );
    const next = offset + page.length;
    return [
      scope,
      "Showtimes " + (offset + 1) + "–" + next + " of " + found.length + "." +
        (long ? " Each page is spread across the dates and theaters." : ""),
      "This covers only " + where + ". Theaters outside it were not searched.",
      ...(film.size === 1 && movie ? [] : ["Movies:", ...[...film].map(([t, k]) => k + " · " + t)]),
      "Theaters:",
      ...theaters,
      "Showtimes:",
      ...lines,
      next < found.length ? "More: offset " + next : "",
      instead,
      note,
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
    for (const s of chosen) titles.add(s.movieTitle);
    const current = { ...(base ?? read()), movie: chosen[0].movieTitle };
    const seats = {
      party: Number.isInteger(input.party) && input.party > 0 ? input.party : 0,
      zone: input.zone === "painted" ? "custom" : input.zone || "anywhere",
      layouts: input.layouts ?? [],
      blocks: String(input.blocks ?? "").trim(),
      skip: input.skip_front_rows ?? 0,
      access: input.avoid_accessible !== false,
      open: ["sides", "front", "behind"].filter((k) =>
        (input.keep_open ?? []).includes(k),
      ),
    };
    const draft = seating(current, seats);
    base = draft;
    for (const s of chosen) used.add(s.id);
    // A broad lookup often comes before a narrow one. The last to list a
    // showtime says what Claude was really after.
    const last = new Set(
      [...used].map((id) => finds.findLast((f) => f.ids.has(id))),
    );
    const lookups = finds.filter((f) => last.has(f));
    const want = lookups.length
      ? combine(lookups.map((f) => f.want))
      : (brief ?? {
          movies: [...titles],
          start: draft.start,
          end: draft.end,
          zip: draft.zip,
          radius: draft.radius,
          areas: draft.areas,
          earliest: "",
          latest: "",
          formats: [],
          theaters: [],
          avoid: [],
          without: [],
          captions: draft.hideOpenCaptions === false ? "include" : "hide",
        });
    const every = input.every_showtime === true;
    const searched = seatFacts({ ...want, open: seats.open, every }, draft);
    tell?.(searched);
    const rules = {
      ...seatingOnly(draft, [...titles]),
      hideOpenCaptions:
        draft.hideOpenCaptions !== false && !chosen.some(hasOpenCaptions),
    };
    // Other showtimes that fit stay queued for "Check more showtimes".
    const picked = new Set(chosen.map((s) => s.id));
    const inScope = (s) =>
      !lookups.length || lookups.some((f) => f.ids.has(s.id));
    const scope = [
      ...chosen,
      ...[...pool.values()].filter(
        (s) => titles.has(s.movieTitle) && !picked.has(s.id) && inScope(s),
      ),
    ];
    const strict = investigator(rules, scope, brand);
    const engine = {
      ...(every ? everyShowtime(strict, rules, scope, brand) : strict),
      // A new lookup replaces what the board covers. Without one, Claude is
      // only looking closer at what's already there.
      searched: lookups.length > 0,
    };
    const results = await examine(engine, chosen, signal);
    signal?.throwIfAborted();
    brief = searched;
    const several = new Set(chosen.map((s) => s.movieTitle)).size > 1;
    return chosen
      .map((show, i) => {
        const { map, result } = results.get(show.id) ?? {};
        const head = [
          key(show),
          several ? show.movieTitle : "",
          show.name,
          when(show),
          ends(show),
          features(show),
        ]
          .filter(Boolean)
          .join(" · ");
        if (!map?.layout)
          return head + "\n  " + (map?.unavailable ? "No seat map for this showing." : "Seat map didn’t load.");
        checked.set(show.id, {
          map,
          result,
          party: draft.party,
          accessible: draft.access === false,
        });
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
            (map.optics ? ". View scores use this room's modeled geometry." : "."),
        ];
        const groups = result?.groups?.slice(0, 3) ?? [];
        if (!groups.length) lines.push("  No suggestion fits these seating rules.");
        else if (result.loose) lines.push("  Nothing fits these seating rules. Closest open seats:");
        for (const g of groups)
          lines.push("  " + register(show, g) + ": " + describeOption(map, g));
        if (input.show_map !== false && i < maxMaps)
          lines.push(
            map.pairs
              ? "  Recliners come in pairs (oo oo) with a small gap between pairs, not an aisle. Keep two people in one pair. Three or more can sit across pairs."
              : "",
            "  Rows, screen first, left to right facing the screen (o open, x taken, w accessible, space = aisle):",
            ...rowMap(map)
              .split("\n")
              .map((l) => "    " + l),
          );
        return lines.filter(Boolean).join("\n");
      })
      .join("\n");
  }

  // "s12.1" is a suggestion; "s12: E7, E6" is Claude's own choice of seats.
  function resolve(pick) {
    const text = String(pick).trim();
    if (options.has(text)) return options.get(text);
    const [, k, seats] = /^(s\d+)\s*:\s*(.+)$/.exec(text) ?? [];
    const show = shows.get(k);
    if (!show) throw Error("“" + text + "” isn’t an option ID or a showtime with seats.");
    const facts = checked.get(show.id);
    if (!facts) throw Error("Check seats for " + k + " before choosing seats there.");
    const group = chosenSeats(facts.map, show, seats, facts);
    // Reuse the engine's own group when it is the same seats.
    const same = facts.result?.groups?.find(
      (g) =>
        !g.split === !group.split &&
        g.group.length === group.group.length &&
        g.group.every((s) => group.group.includes(s)),
    );
    return options.get(register(show, same ?? group));
  }

  // The person changed Claude's filters. Search again with exactly those, no
  // model needed. Nothing is kept unless some showtimes fit.
  async function refine(want, signal) {
    const changes = [
      { field: "start", value: want.start },
      { field: "end", value: want.end },
      ...(want.areas.length
        ? [{ field: "areas", value: want.areas.join("|") }]
        : [
            { field: "zip", value: want.zip },
            { field: "radius", value: String(want.radius) },
          ]),
    ];
    const draft = seating(plan(base ?? read(), changes, today), want);
    const catalog = await listings(draft, signal);
    signal?.throwIfAborted();
    const tests = Object.values(testsFor(want));
    const found = catalog.filter(
      (s) =>
        (!want.movies.length || want.movies.includes(s.movieTitle)) &&
        tests.every((test) => test(s)),
    );
    if (!found.length)
      throw Error("No showtimes fit that change, so I kept your last search.");
    const movies = [...new Set(found.map((s) => s.movieTitle))];
    base = {
      ...draft,
      movie: movies[0],
      hideOpenCaptions: want.captions === "hide",
    };
    const rules = { ...seatingOnly(base, movies), hideOpenCaptions: false };
    const strict = investigator(rules, found, brand);
    const engine = want.every ? everyShowtime(strict, rules, found, brand) : strict;
    pool = new Map(found.map((s) => [s.id, s]));
    if (want.movies.length)
      for (const m of brief?.movies ?? [])
        if (!want.movies.includes(m)) dropped.add(m);
    for (const m of want.movies) dropped.delete(m);
    brief = seatFacts({ ...want, start: draft.start, end: draft.end }, draft);
    return engine;
  }

  return {
    tools: { find_showtimes, check_seats },
    begin,
    reset,
    refine,
    brief: () => brief,
    option(k) {
      try {
        return resolve(k);
      } catch {
        return undefined;
      }
    },
    verify(picks) {
      picks.forEach(resolve);
    },
    // Give a card already on screen a stable ID for follow-up questions.
    label(row) {
      const group = row.picked ?? row.groups?.[0];
      return group ? register(row, group) : key(row);
    },
  };
}
