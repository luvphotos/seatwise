import { investigator, plan } from "./seat-agent.mjs";
import { shortlist } from "./chat-context.mjs";
import { categories } from "./experience.mjs";
import { prepare } from "./ranking.mjs?v=5";
import { loadMaps } from "./live-map.mjs";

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
  const read = () => session?.p ?? initial ?? seed();
  const rows = () => session?.results ?? source().rows;
  function context(displayed) {
    const { choices, matches } = shortlist(rows(), displayed);
    const { cells, ...filters } = read();
    if (filters.areas.length) {
      delete filters.zip;
      delete filters.radius;
    }
    const shows = lastCatalog?.shows ?? source().shows;
    return {
      choices,
      data: {
        agent: true,
        today,
        weekday: new Date(today + "T12:00:00").toLocaleDateString("en-US", {
          weekday: "long",
        }),
        filters,
        experiences: categories,
        titles: [...new Set(shows.map((s) => s.movieTitle))]
          .slice(0, 20)
          .map((n) => n.slice(0, 70)),
        search: session
          ? {
              ...stats(),
              remaining: session.candidates.length - session.maps.size,
              scope: session.description,
              theaters: [
                ...new Set(session.candidates.map((s) => s.name)),
              ].slice(0, 12),
            }
          : source().stats,
        matches,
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
  async function scan(signal, all) {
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
      paint(active, report().text, !!running, stop);
    };
    try {
      await auditoriums.ready;
      signal.throwIfAborted();
      const pending = active.candidates
        .filter((s) => !active.maps.has(s.id))
        .slice(0, all ? Infinity : 36);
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
    const previous = structuredClone(read());
    const draft = restore ?? plan(previous, changes, today);
    const shows = await listings(listingQuery(draft), signal);
    signal.throwIfAborted();
    const next = investigator(draft, shows, brand);
    initial ??= previous;
    session = {
      ...next,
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
  return {
    context,
    apply,
    progress: stats,
    currentMovie: () => read().movie,
    top: () => rows().slice(0, 3),
    more: (signal) =>
      session ? scan(signal, false) : apply([], signal, null, false),
    canLoad: () =>
      !!session && !running && session.maps.size < session.candidates.length,
    inspect: (r) => {
      const latest = rows().find((s) => s.id === r.id);
      if (!latest) return false;
      inspect(latest);
      return true;
    },
    clearAgent() {
      running?.abort();
      session = initial = lastCatalog = null;
      paint(null);
    },
    resume() {
      if (session) paint(session, report().text, false);
    },
  };
}
