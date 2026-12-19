// Run the same chats through several models with the real prompt, tools,
// listings and seat maps, then compare mistakes, speed and cost.
//
//     npm run dev                                (in another terminal)
//     node scripts/compare-models.mjs            (uses API credits)
//     node scripts/compare-models.mjs --dry      (no key, checks the script)
//
// The key comes from ANTHROPIC_API_KEY or .dev.vars and is never printed.
import { readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import Anthropic from "@anthropic-ai/sdk";
import { createAgent } from "../web/agent-session.js";

const arg = (name, value) => {
  const at = process.argv.indexOf("--" + name);
  return at < 0 ? value : process.argv[at + 1];
};
const dry = process.argv.includes("--dry");
const site = arg("site", "http://localhost:3000");
const repeats = +arg("repeats", 2);
const budget = +arg("budget", 5); // Dollars. Nothing new starts past this.
const effort = arg("effort", "medium");
const only = arg("only", ""); // Part of a chat name, such as Question.
const models = arg("models", "claude-sonnet-5-5,claude-haiku-5-5").split(",");
// Dollars per million tokens: input, output, cache write, cache read.
const prices = {
  "claude-sonnet-5-5": () => [2, 10, 2.5, 0.1],
  "claude-haiku-5-5": (prompt) => (prompt > 100_000 ? HAIKU_LONG : HAIKU),
};
const HAIKU = [0.1, 0.5, 0.125, 0.01],
  HAIKU_LONG = HAIKU.map((n) => n * 5);

let key = process.env.ANTHROPIC_API_KEY;
if (!key)
  try {
    key = /^\s*ANTHROPIC_API_KEY\s*=\s*["']?([^"'\s]+)/m.exec(readFileSync(".dev.vars", "utf8"))?.[1];
  } catch {}
if (!key && !dry) {
  console.error("Add ANTHROPIC_API_KEY=… to .dev.vars first (Git ignores it), or use --dry.");
  process.exit(1);
}
const client = dry ? null : new Anthropic({ apiKey: key, maxRetries: 3, timeout: 90_000 });

// The prompt and tools exactly as the Worker sends them.
const bundle = await build({
  entryPoints: ["worker/assistant.ts"], bundle: true, write: false, format: "esm",
  plugins: [{
    name: "no-storage",
    setup(b) {
      b.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: "cf", namespace: "fake" }));
      b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({ contents: "export class DurableObject {}" }));
    },
  }],
});
const { system, tools } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

// Both models read the same copy of every listing and seat map.
const network = globalThis.fetch;
const saved = new Map();
globalThis.fetch = async (url, init) => {
  if (typeof url !== "string" || !url.startsWith("/")) return network(url, init);
  if (!saved.has(url))
    saved.set(url, (async () => {
      const res = await network(site + url);
      return { status: res.status, body: await res.arrayBuffer(), headers: [...res.headers].filter(([k]) => !/encoding|length/.test(k)) };
    })());
  const { status, body, headers } = await saved.get(url);
  return new Response(body.slice(0), { status, headers });
};
// Stand in for the browser's listing worker.
globalThis.self = { postMessage() {} };
await import("../web/search-worker.mjs");
const load = globalThis.self.onmessage;
let turnstile = Promise.resolve();
globalThis.Worker = class {
  postMessage(data) {
    // One at a time, since they share `self`.
    turnstile = turnstile.then(async () => {
      globalThis.self.postMessage = (out) => this.onmessage({ data: structuredClone(out) });
      await load({ data });
    });
  }
  terminate() {}
};

const today = new Date().toLocaleDateString("sv-SE");
const seed = {
  movie: "Dune: Part Three (2026)", party: 2, brands: [], theaters: [], areas: [], zip: "10001",
  radius: "5", start: today, end: today, preferredDate: "", earliest: "", latest: "",
  strictTime: false, picks: [], excluded: [], preferredFormats: [], layouts: [],
  rows: 1, spaces: 1, minBlock: 1, minSeat: "0", minRoom: "0", crowd: "100",
  zone: "anywhere", access: true, sides: false, front: false, behind: false, heated: false,
  skip: "0", recline: "", blocks: "", bounds: "", objective: "", hideOpenCaptions: true, cells: [],
};
const listingQuery = ({ areas, zip, radius, start, end }) =>
  new URLSearchParams(areas.length ? { areas: areas.join(","), start, end } : { zip, radius, start, end }).toString();
const brand = (s) => s.name.match(/^(AMC|Regal|Cinemark|Alamo Drafthouse|Showcase|Harkins|Marcus|B&B|Landmark)\b/i)?.[0] || "Other";

// Each check returns what went wrong, or nothing.
// Replying through show_results looks the same to the person.
const chat = (t) => [t.calls.some((c) => c !== "show_results") && "searched instead of answering", !t.reply && "no reply"];
const found = (t) => [!t.searched && "never checked seats", !t.matches.length && "no picks"];
const every = (t, test, problem) => t.matches.some((m) => !test(m)) && problem;
const inAreas = (t) => [
  t.brief?.areas?.slice().sort().join() !== "Nassau,Queens,Suffolk" && "searched " + (t.brief?.areas?.join() || "a circle around " + t.brief?.zip),
  t.board.some((r) => !["Nassau", "Queens", "Suffolk"].includes(r.area)) && "showed theaters outside the areas",
];
const has = (m, format) => [...(m.formats ?? []), m.format, m.amenities].join(" ").includes(format);
const chats = [
  ["Question", [["whats the best thing after dolby cinmea?", chat]]],
  ["Opinion and thanks", [["is imax 70mm really worth it over regular imax?", chat], ["ok thanks", chat]]],
  ["Question during a search", [
    ["avengers in dolby at an amc within 15 miles of 10001, dec 23 to 27, 2 seats, after 12 pm",
      (t) => [...found(t), every(t, (m) => m.time >= "12:00", "picked a morning show"), every(t, (m) => has(m, "Dolby"), "picked a non-Dolby show"), t.brief?.earliest !== "12:00" && "left out the noon filter"]],
    ["whats the best thing after dolby cinema?", chat],
    ["not empire or lincoln square, and only the 26th and 27th",
      (t) => [...found(t), every(t, (m) => !/Empire|Lincoln/.test(m.name), "kept a theater that was ruled out"), every(t, (m) => /-2[67]$/.test(m.date), "wrong dates"), every(t, (m) => m.time >= "12:00", "forgot after 12 PM"), every(t, (m) => has(m, "Dolby"), "forgot Dolby"), (t.brief?.avoid?.length ?? 0) < 2 && "left out the theater filter"]],
    ["now for 5. 2 together and 3 together is fine but one group has to be top or center, the other can be wherever",
      (t) => [...found(t), t.brief?.party !== 5 && "wrong group size", !/\|/.test(t.brief?.blocks ?? "") && "didn't split the group", every(t, (m) => !/Empire|Lincoln/.test(m.name), "brought back a theater")]],
  ]],
  ["Dix Hills", [["find me tickets in dix hills center dolby cinema after 12 pm, saturday or sunday",
    (t) => [...found(t), every(t, (m) => m.time >= "12:00", "picked a morning show"), every(t, (m) => has(m, "Dolby"), "picked a non-Dolby show"), every(t, (m) => [0, 6].includes(new Date(m.date + "T12:00").getDay()), "not a weekend")]]]],
  ["Impossible mix", [["5 seats together with recliners, preferably infinity vision, till the 31st at an amc",
    (t) => [...found(t), every(t, (m) => /^AMC/.test(m.name), "not an AMC"), !t.matches.some((m) => has(m, "Infinity Vision")) && "didn't switch to a movie in Infinity Vision", t.brief?.party !== 5 && "wrong group size"]]]],
  ["Huntington", [
    ["can you find me a boly cinem tahtre two seats center next weekened from fridayno statne island no stonybrook",
      (t) => [...found(t), every(t, (m) => has(m, "Dolby"), "picked a non-Dolby show"), every(t, (m) => !/Staten|Stony/.test(m.name), "kept a place that was ruled out")]],
    ["if its in mnahtten can you amke the movie end time prefranabbly before 1am if its in longisland time doesn tmatter just not ealry morning",
      (t) => [...found(t), /(?:no|any|isn.t|aren.t|none)[^.]{0,30}long island/i.test(t.reply) && "said Long Island has none", /don.t have[^.]*end/i.test(t.reply) && "said end times are missing", !t.board.some((r) => /Huntington/.test(r.name)) && "missed Huntington"]],
    ["there are some in long island huntitntogn square",
      (t) => [...found(t), !t.board.some((r) => /Huntington/.test(r.name)) && "missed Huntington", !t.board.some((r) => !/Huntington/.test(r.name)) && "dropped the other theaters"]],
    ["show me all the times now with thutntngigotjn",
      (t) => [!t.brief?.every && "didn't ask for every time", t.board.filter((r) => /Huntington/.test(r.name)).length < 3 && "hid Huntington times", /left (?:those|them|these) (?:off|out)/.test(t.reply) && "said it left times out"]],
  ], { zip: "11375", radius: "15", movie: "Avengers: Doomsday (2026)" }],
  ["No 3D", [
    ["avengers dec 21 to 27 around huntington long island, infinity vision or dolby, after 11 am. 5 of us, 2 and 3 split is fine",
      (t) => [...found(t), t.board.some((r) => /Majestic/.test(r.name)) && "crossed the Sound to Connecticut"]],
    ["no 3d",
      (t) => [...found(t), t.board.some((r) => has(r, "3D")) && "left 3D showings on the board", !t.brief?.without?.includes("3D") && "didn't set the filter", t.board.some((r) => /Majestic/.test(r.name)) && "crossed the Sound to Connecticut"]],
  ], { zip: "11375", radius: "15", movie: "Avengers: Doomsday (2026)" }],
  ["Recliners", [
    ["avengers doomsday dec 25 to 27 around forest hills, no 3d. 5 of us, 2 and 3 split, center",
      (t) => [...found(t), t.board.some((r) => has(r, "3D")) && "left 3D showings on the board"]],
    ["i prefer recliners",
      (t) => [...found(t), t.board.some((r) => !/reclin/i.test(r.amenities ?? "")) && "left rooms without recliners on the board", t.board.some((r) => has(r, "3D")) && "brought 3D back"]],
  ], { zip: "11375", radius: "5", movie: "Avengers: Doomsday (2026)" }],
  ["Named areas", [
    ["avengers doomsday dec 25 to 27 nassau sufflok and queens, 5 of us 2 and 3 split, center, no 3d",
      (t) => [...found(t), ...inAreas(t)]],
    ["i prefer recliners", (t) => [...found(t), ...inAreas(t)]],
    ["anything in farmingdale?", (t) => [...found(t), ...inAreas(t)]],
  ], { zip: "11375", radius: "15", movie: "Avengers: Doomsday (2026)" }],
  ["Every date", [["show me every date dune is playing near 10001, 2 seats",
    (t) => [...found(t), every(t, (m) => /Dune/.test(m.movieTitle), "wrong movie"), !(Date.parse(t.brief?.end) - Date.parse(today) > 120 * 86400000) && "stopped too early"]]]],
  ["Far presale", [["any metropolitan opera showings in june 2027 near 10001? 2 seats",
    (t) => [...found(t), every(t, (m) => m.date >= "2027-06-01", "wrong month")]]]],
  ["Not on sale", [["can i get seats for the beekeeper 2 in january near 10001",
    (t) => [!/on sale/i.test(t.reply) && "didn't say tickets aren't on sale", t.matches.length && "picked something else"]]]],
  ["Lookup question", [["is dune in imax near me tomorrow?", (t) => [!t.calls.includes("find_showtimes") && "answered without looking", !t.reply && "no reply"]]]],
];

let spent = 0;
async function ask(model, messages, run) {
  const params = {
    model, max_tokens: 16000, cache_control: { type: "ephemeral" },
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    tools, messages, output_config: { effort },
  };
  const started = performance.now();
  const message = dry ? pretend(messages) : await client.messages.stream(params).finalMessage();
  run.seconds += (performance.now() - started) / 1000;
  const u = message.usage;
  const read = u.cache_read_input_tokens ?? 0, write = u.cache_creation_input_tokens ?? 0;
  const [input, output, w, r] = prices[model](u.input_tokens + read + write);
  const cost = (u.input_tokens * input + u.output_tokens * output + write * w + read * r) / 1e6;
  run.cost += cost;
  spent += cost;
  run.calls.push(...message.content.filter((b) => b.type === "tool_use").map((b) => b.name));
  if (!["end_turn", "tool_use"].includes(message.stop_reason)) throw Error("Stopped: " + message.stop_reason);
  return Response.json({ content: message.content });
}
// A fixed stand-in so --dry can follow the whole path without a model.
function pretend(messages) {
  const last = messages.at(-1).content, n = messages.length;
  const said = typeof last === "string" ? last.split("<message>")[1] : last.map((b) => b.content).join("\n");
  const use = (name, input) => ({ content: [{ type: "tool_use", id: "t" + n, name, input }], stop_reason: "tool_use", usage: { input_tokens: 1, output_tokens: 1 } });
  if (n === 1 && /best thing|worth it|thanks/.test(said))
    return { content: [{ type: "text", text: "IMAX." }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } };
  if (n === 1) return use("find_showtimes", { note: "Looking", start: today, end: today, movie: "", zip: "10001", radius: 15, areas: [], earliest: "12:00", latest: "", formats: ["Dolby Cinema"], theater: "AMC", exclude_theaters: [], exclude_formats: [], open_captions: "setting", offset: 0 });
  const ids = [...said.matchAll(/^(s\d+) /gm)].slice(0, 6).map((m) => m[1]);
  if (n === 3 && ids.length) return use("check_seats", { note: "Checking", showtimes: ids, party: 2, zone: "anywhere", layouts: [], blocks: "", skip_front_rows: 0, avoid_accessible: true, keep_open: [], show_map: false });
  return use("show_results", { picks: [...said.matchAll(/^ {2}(s\d+\.1): /gm)].slice(0, 3).map((m) => m[1]), reply: "Here." });
}

const results = [];
async function play(model, [name, turns, start], round) {
  let board;
  const agent = createAgent({
    seed: () => structuredClone({ ...seed, ...start }),
    source: () => ({ shows: [], key: "", time: 0, maps: new Map(), rows: [], stats: {} }),
    brand, today, listingQuery, paint: (state) => (board = state), inspect() {},
    auditoriums: { ready: Promise.resolve(), apply() {} },
  });
  const history = [];
  let displayed = [];
  for (const [text, check] of turns) {
    if (spent > budget) return;
    const run = { model, name, round, text, seconds: 0, cost: 0, calls: [] };
    const started = performance.now();
    try {
      const turn = await agent.converse({
        text, history: history.slice(-4), displayed, signal: new AbortController().signal,
        api: (_, body) => ask(model, body.messages, run),
      });
      if (turn.matches.length) displayed = turn.matches.map((m) => m.id);
      // The app then checks everything else the filters cover.
      if (turn.searched) await agent.rest(new AbortController().signal);
      turn.board = board?.results ?? [];
      turn.brief = agent.brief();
      Object.assign(run, { progress: agent.progress(), reply: turn.reply, searched: turn.searched, brief: agent.brief(), matches: turn.matches });
      run.problems = [...check({ ...run, board: turn.board }), turn.exhausted && "ran out of steps"].filter(Boolean);
      history.push({ role: "user", text }, { role: "assistant", text: (turn.reply || "").slice(0, 500) });
    } catch (e) {
      run.problems = ["error: " + String(e.message).slice(0, 200)];
    }
    run.total = (performance.now() - started) / 1000;
    run.matches = (run.matches ?? []).map((m) => [m.name, m.date, m.displayTime, m.movieTitle, Math.round(m.score)].join(" · "));
    results.push(run);
  }
}
// Both models take each chat side by side, a few chats at a time.
const jobs = [];
for (let round = 1; round <= repeats; round++)
  for (const c of chats.filter(([name]) => name.includes(only))) for (const m of models) jobs.push([m, c, round]);
const queue = jobs.values();
await Promise.all(Array.from({ length: 4 }, async () => { for (const j of queue) await play(...j); }));

for (const [name, turns] of chats)
  for (const [text] of turns) {
    console.log("\n" + name + ": " + text);
    for (const m of models)
      for (const r of results.filter((r) => r.model === m && r.name === name && r.text === text)) {
        console.log(`  ${r.problems.length ? "✖" : "✔"} ${m} #${r.round} · model ${r.seconds.toFixed(1)}s · $${r.cost.toFixed(4)} · ${r.calls.join(", ") || "no tools"}${r.problems.length ? " · " + r.problems.join("; ") : ""}`);
        console.log("      " + String(r.reply ?? "").replace(/\s+/g, " ").slice(0, 420));
        if (r.progress?.total) console.log("      Board: " + JSON.stringify(r.progress) + " " + JSON.stringify(r.brief));
      }
  }
console.log("\nTotals");
for (const m of models) {
  const own = results.filter((r) => r.model === m), times = own.map((r) => r.seconds).sort((a, b) => a - b);
  console.log(`  ${m}: ${own.filter((r) => !r.problems.length).length}/${own.length} clean · median ${times[times.length >> 1]?.toFixed(1)}s · $${own.reduce((n, r) => n + r.cost, 0).toFixed(3)}`);
}
if (spent > budget) console.log("  Stopped early at the $" + budget + " limit.");
const out = arg("out");
if (out) writeFileSync(out, JSON.stringify(results, null, 1));
