import { investigator, plan } from "./seat-agent.mjs";
import { shortlist } from "./chat-context.mjs";
import { prepare, roomScore } from "./ranking.mjs?v=5";
import { loadMaps } from "./live-map.mjs";
import { createTools, hints, opening, runTurn } from "./claude-agent.mjs";
import { readReply } from "./reply-stream.mjs";

export function createAgent({
  seed,
  source,
  brand,
  today,
  auditoriums,
  listingQuery,
  paint,
  inspect,
}) {
  let session, running, initial, lastCatalog;
  // Claude may check several batches before it answers. Keep the board still
  // until then instead of swapping the results each time.
  let held = false;
  const show = (stop) => {
    if (!held) paint(session, { running: !!running, stop });
  };
  const read = () => session?.p ?? initial ?? seed();
  const rows = () => session?.results ?? source().rows;
  function context(displayed) {
    const { choices, matches } = shortlist(rows(), displayed);
    const shows = lastCatalog?.shows ?? source().shows;
    return {
      choices,
      data: {
        today,
        weekday: new Date(today + "T12:00:00").toLocaleDateString("en-US", {
          weekday: "long",
        }),
        // Background only. The person's own words decide.
        filters: hints(seed()),
        ...(session ? { lastSearch: hints(session.p) } : {}),
        titles: [...new Set(shows.map((s) => s.movieTitle))]
          .slice(0, 20)
          .map((n) => n.slice(0, 70)),
        search: session
          ? {
              ...stats(),
              remaining: session.candidates.length - session.maps.size,
              scope: session.description,
            }
          : source().stats,
        // The cards the person can see, with IDs Claude can pick again.
        cards: matches
          .filter((m) => m.shown)
          .map(({ number, shown, ...facts }) => ({
            option: tools.label(choices[number - 1]),
            ...facts,
          })),
      },
    };
  }
  function stats() {
    return {
      busy: !!running,
      checked: session?.maps.size ?? 0,
      total: session?.candidates.length ?? 0,
      count: session?.results.length ?? 0,
      unverified: session?.missing ?? 0,
    };
  }
  function report() {
    const { checked, total, count, unverified } = stats();
    return {
      text:
        session.description +
        "\nChecked " +
        checked +
        " of " +
        total +
        " showtimes" +
        (session.p.brands.length
          ? " for " + session.p.brands.join(" or ")
          : "") +
        ". " +
        count +
        (count === 1 ? " match." : " matches.") +
        (unverified ? " Couldn’t verify " + unverified + " maps." : ""),
    };
  }
  async function listings(key, signal) {
    const src = source();
    if (src.key === key && Date.now() - src.time < 300000) return src.shows;
    if (lastCatalog?.key === key && Date.now() - lastCatalog.time < 300000)
      return lastCatalog.shows;
    const worker = new Worker(new URL("./search-worker.mjs", import.meta.url), {
      type: "module",
    });
    try {
      const data = await new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
        worker.onmessage = ({ data }) =>
          data.error ? reject(Error(data.error)) : resolve(data);
        worker.onerror = () =>
          reject(Error("I couldn’t load listings. Try again."));
        worker.postMessage(key);
      });
      lastCatalog = { key, time: Date.now(), shows: data.shows };
      return data.shows;
    } finally {
      worker.terminate();
    }
  }
  async function scan(signal, all, list) {
    const active = session;
    const controller = new AbortController();
    running = controller;
    const stop = () => controller.abort();
    signal.addEventListener("abort", stop, { once: true });
    let timer;
    const update = () => {
      timer = null;
      if (active !== session || signal.aborted) return;
      active.results.sort(active.compare);
      show(stop);
    };
    try {
      await auditoriums.ready;
      signal.throwIfAborted();
      const pending = (list ?? active.candidates)
        .filter((s) => !active.maps.has(s.id))
        .slice(0, list || all ? Infinity : 36);
      const shows = new Map(pending.map((s) => [s.id, s]));
      function receive(map) {
        if (controller.signal.aborted || signal.aborted) return;
        const show = shows.get(map.id);
        active.maps.set(map.id, map);
        if (map.layout) {
          if (!map.byId) {
            prepare(map);
            auditoriums.apply(show, map);
          }
          const result = active.evaluate(show, map);
          if (result) active.results.push(result);
        } else active.missing++;
        if (!timer) timer = setTimeout(update, 200);
      }
      update();
      const ids = [];
      const cache = source().maps;
      for (const show of pending) {
        const old = active.cache?.get(show.id) ?? cache.get(show.id);
        if (old?.layout && old.checked > Date.now() / 1000 - 45) receive(old);
        else ids.push(show.id);
      }
      active.cache = null;
      await loadMaps(ids, false, controller.signal, receive);
    } catch (e) {
      if (!controller.signal.aborted) throw e;
    } finally {
      signal.removeEventListener("abort", stop);
      clearTimeout(timer);
      running = null;
      update();
    }
    signal.throwIfAborted();
    const result = report();
    if (controller.signal.aborted) {
      result.text = "Stopped. " + result.text;
      result.stopped = true;
    }
    return result;
  }
  async function apply(changes, signal, restore, all) {
    // Keep to the showtimes Claude found rather than every listing.
    if (all && session && !restore && !changes.length) return scan(signal, true);
    const previous = structuredClone(read());
    const draft = restore ?? plan(previous, changes, today);
    const shows = await listings(listingQuery(draft), signal);
    signal.throwIfAborted();
    const next = investigator(draft, shows, brand);
    initial ??= previous;
    session = {
      ...next,
      shows: new Map(next.candidates.map((s) => [s.id, s])),
      cache: session?.maps,
      maps: new Map(),
      results: [],
      missing: 0,
    };
    const result = await scan(signal, all);
    if (!restore && JSON.stringify(previous) !== JSON.stringify(session.p))
      result.previous = previous;
    return result;
  }
  // Claude picked these showtimes. Re-score every map already loaded under
  // the new seating rules, then load the rest. The results board updates live.
  async function examine(engine, chosen, signal) {
    const previous = session;
    const films = (p) => p.movies ?? [p.movie];
    const same =
      !!previous && films(previous.p).some((m) => films(engine.p).includes(m));
    const maps = same ? previous.maps : new Map();
    // Seats sell between messages, so reload a chosen map that has aged.
    for (const { id } of chosen)
      if (!(maps.get(id)?.checked > Date.now() / 1000 - 60)) maps.delete(id);
    const known = new Map(
      [
        ...(same ? (previous.shows?.values() ?? previous.candidates) : []),
        ...engine.candidates,
      ].map(
        (s) => [s.id, s],
      ),
    );
    session = {
      ...engine,
      shows: known,
      cache: same ? null : previous?.maps,
      maps,
      results: [],
      missing: 0,
    };
    for (const [id, map] of maps) {
      if (!map.layout) {
        session.missing++;
        continue;
      }
      const result = known.has(id) && session.evaluate(known.get(id), map);
      if (result) session.results.push(result);
    }
    await scan(signal, false, chosen);
    return new Map(
      chosen.map((s) => [
        s.id,
        {
          map: session.maps.get(s.id),
          result: session.results.find((r) => r.id === s.id),
        },
      ]),
    );
  }
  // Claude can pick a card from the manual search that this chat hasn't
  // checked itself. Bring its map along so the card still appears.
  function adopt(id) {
    if (!session || session.maps.get(id)?.layout) return;
    const row = source().rows.find((r) => r.id === id);
    if (!row?.map?.layout) return;
    const show = session.shows.get(id) ?? row;
    session.shows.set(id, show);
    session.maps.set(id, row.map);
    if (!session.candidates.some((s) => s.id === id))
      session.candidates.push(show);
  }
  // Put Claude's picks first on the board, with the seats it chose. They stay
  // there while more showtimes load.
  function feature(picks) {
    const order = new Map(picks.map((o, i) => [o.id, i]));
    const { compare } = session;
    session.compare = (a, b) =>
      (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) ||
      compare(a, b);
    for (const { id, group } of picks) {
      const at = session.results.findIndex((r) => r.id === id);
      const map = session.maps.get(id);
      const row = session.results[at] ?? {
        ...session.shows.get(id),
        map,
        busy: map.busy,
        room: roomScore(session.shows.get(id)).value,
        groups: [],
        agent: true,
      };
      const next = {
        ...row,
        featured: true,
        blocks: undefined,
        ...group,
        groups: [group, ...row.groups.filter((g) => g !== group)],
      };
      if (at < 0) session.results.push(next);
      else session.results[at] = next;
    }
    session.results.sort(session.compare);
    // The chat header names the movie of the top pick.
    const { movieTitle } = session.shows.get(picks[0].id);
    session.p = { ...session.p, movie: movieTitle };
  }
  const tools = createTools({
    read,
    filters: seed,
    today,
    brand,
    listings: (draft, signal) => listings(listingQuery(draft), signal),
    examine,
  });
  async function converse({
    text,
    history,
    displayed,
    api,
    signal,
    onStep,
    onReply,
  }) {
    const previous = structuredClone(read());
    const before = session;
    tools.begin();
    held = true;
    let turn;
    try {
      turn = await runTurn({
        request: async (body, s, onPart) =>
          readReply(await api("assistant", { ...body, stream: true }, s), onPart),
        opening: opening({ context: context(displayed).data, history, text }),
        tools: tools.tools,
        signal,
        onStep,
        onReply,
        verify: tools.verify,
      });
    } finally {
      held = false;
    }
    if (session && JSON.stringify(previous) !== JSON.stringify(session.p)) {
      initial ??= previous;
      turn.previous = previous;
    }
    // Show the exact seats Claude chose, from maps that are still loaded.
    const chosen = new Map();
    for (const pick of turn.picks) {
      const option = tools.option(pick);
      if (option) adopt(option.id);
      if (
        option &&
        !chosen.has(option.id) &&
        chosen.size < 3 &&
        session?.shows?.has(option.id) &&
        session.maps.get(option.id)?.layout
      )
        chosen.set(option.id, option);
    }
    const picks = [...chosen.values()];
    if (picks.length) {
      feature(picks);
      turn.matches = picks.map((option) => ({
        ...session.results.find((r) => r.id === option.id),
        picked: option.group,
      }));
    } else
      // A card from the manual search, before any chat search has run.
      turn.matches = turn.picks.flatMap((pick) => {
        const option = tools.option(pick);
        const row = option && rows().find((r) => r.id === option.id);
        return row ? [{ ...row, ...option.group, picked: option.group }] : [];
      });
    if (session) turn.report = report().text;
    if (session && (picks.length || session !== before)) show();
    return turn;
  }
  return {
    context,
    converse,
    apply,
    progress: stats,
    currentMovie: () => rows()[0]?.movieTitle ?? read().movie,
    top: () => rows().slice(0, 3),
    more: (signal) =>
      session ? scan(signal, false) : apply([], signal, null, false),
    canLoad: () =>
      !!session && !running && session.maps.size < session.candidates.length,
    inspect: (r) => {
      const latest = rows().find((s) => s.id === r.id);
      if (!latest) return false;
      inspect(r.picked ? { ...latest, ...r.picked, picked: r.picked } : latest);
      return true;
    },
    // Stop loading maps but keep what has been found.
    stop() {
      running?.abort();
      return !!running;
    },
    clearAgent() {
      running?.abort();
      session = initial = lastCatalog = null;
      tools.reset();
      paint(null);
    },
    resume() {
      if (session) show();
    },
  };
}
