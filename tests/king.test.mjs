import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { firsts } from "../web/visits.mjs";

const { outputFiles } = await build({
  stdin: {
    contents: `export * from "./worker/king"; export * from "./worker/scores"; export { merge } from "./worker/nightly"; export { SiteStats } from "./worker/stats";`,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true, write: false, format: "esm",
  plugins: [{ name: "fake", setup(b) {
    b.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: "cf", namespace: "fake" }));
    b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({ contents: "export class DurableObject {constructor(ctx, env){this.ctx=ctx;this.env=env}}" }));
  } }],
});
const { king, ping, readPing, readScores, isFilm, wikipediaScores, merge, SiteStats } = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));

const origin = "https://movieseats.app";
function setup(secret = "test only") {
  const stats = new SiteStats({ storage: { kv: Object.assign(new Map(), { put: Map.prototype.set }) } }, {});
  stats.dashboard = (days) => ({ days });
  stats.usage = () => ({ day: 1, perDay: 500 });
  stats.automate = async () => true;
  stats.ping = (p) => (stats.last = p);
  return { ADMIN_PASSWORD: secret, AI_BUDGET: { getByName: () => stats }, ASSETS: { fetch: async () => new Response("the page") }, stats };
}
const ask = (env, path = "/king", init = {}) => king(new Request(origin + path, init), env, {});
const login = (env, password, headers = {}) =>
  ask(env, "/king", { method: "POST", headers: { origin, ...headers }, body: new URLSearchParams({ password }) });

test("the owner's page stays shut without the password", async () => {
  const env = setup();
  assert.match(await (await ask(env)).text(), /type="password"/);
  for (const path of ["/king/data", "/king/run", "/king/king.html"]) assert.equal((await ask(env, path)).status, 401);
  assert.equal((await login(env, "wrong")).status, 403);
  assert.equal((await login(env, "test only", { origin: "https://example.com" })).status, 403);
  assert.equal((await ask(setup(""))).status, 503);
  assert.equal((await login(setup(""), "")).status, 503);
  const later = Math.floor(Date.now() / 1000) + 999;
  for (const value of [later + "." + "0".repeat(64), "", "x"])
    assert.equal((await ask(env, "/king/data", { headers: { Cookie: "__Host-king=" + value } })).status, 401);
});

test("the right password opens it, and a changed password signs everyone out", async () => {
  const env = setup();
  const res = await login(env, "test only");
  const set = res.headers.get("Set-Cookie");
  assert.equal(res.status, 303);
  assert.match(set, /Secure; HttpOnly; SameSite=Strict/);
  assert.doesNotMatch(set, /test only/);
  const headers = { Cookie: set.split(";")[0] };
  assert.equal(await (await ask(env, "/king", { headers })).text(), "the page");
  assert.deepEqual(await (await ask(env, "/king/data?days=999", { headers })).json(), { days: 7, budget: { day: 1, perDay: 500 } });
  assert.equal((await ask(env, "/king/run", { headers })).status, 404);
  assert.equal((await ask(env, "/king/run", { method: "POST", headers: { ...headers, origin } })).status, 200);
  assert.equal((await ask(env, "/king/run", { method: "POST", headers: { ...headers, origin: "https://example.com" } })).status, 403);
  assert.equal((await ask({ ...env, ADMIN_PASSWORD: "new" }, "/king/data", { headers })).status, 401);
});

test("guessing stops after five tries, for that person only", async () => {
  const env = setup();
  for (let i = 0; i < 5; i++) assert.equal((await login(env, "no", { "CF-Connecting-IP": "192.0.2.1" })).status, 403);
  assert.equal((await login(env, "test only", { "CF-Connecting-IP": "192.0.2.1" })).status, 429);
  assert.equal((await login(env, "test only", { "CF-Connecting-IP": "192.0.2.2" })).status, 303);
});

test("a visit report keeps only known, anonymous details", async () => {
  const body = { tab: crypto.randomUUID(), page: "Home", view: true, first: { day: true }, phone: 1, zip: "10001",
    events: [["movie", "Dune"], ["secret", "x"], ["movie", "<b>"], ["ticket", "x".repeat(81)], "bad"] };
  const request = Object.assign(new Request(origin), { cf: { country: "US", region: "New York", city: "Albany" } });
  assert.deepEqual(readPing(body, request), { tab: body.tab, page: "Home", view: true,
    first: { day: true, week: false, month: false, ever: false }, phone: false, area: "New York", events: [["movie", "Dune"]] });
  assert.equal(readPing({ ...body, page: "Elsewhere" }, request), undefined);
  assert.equal(readPing({ ...body, tab: "me" }, request), undefined);
  const env = setup();
  const send = (text, o = origin) => ping(new Request(origin + "/api/ping", { method: "POST", headers: { origin: o }, body: text }), env);
  assert.equal((await send(JSON.stringify(body))).status, 204);
  assert.equal((await send(JSON.stringify(body), "https://example.com")).status, 403);
  assert.equal((await send("{")).status, 400);
  assert.equal((await send(" ".repeat(3000) + JSON.stringify(body))).status, 400);
});

test("a visitor counts once a day, week and month", () => {
  assert.deepEqual(firsts(null, "2026-12-18"), { ever: true, day: true, week: true, month: true });
  assert.deepEqual(firsts("2026-12-18", "2026-12-18"), { ever: false, day: false, week: false, month: false });
  assert.deepEqual(firsts("2026-12-14", "2026-12-20"), { ever: false, day: true, week: false, month: false });
  assert.deepEqual(firsts("2026-12-31", "2027-01-01"), { ever: false, day: true, week: false, month: true });
});

const film = (text, date = "2026|12|18") => `{{Infobox film\n| released = {{Film date|${date}|United States}}\n}}\n${text}`;
test("scores are read from the ways Wikipedia writes them", () => {
  const usual = readScores(`On the [[review aggregator]] website [[Rotten Tomatoes]], 78% of 285 critics' reviews are positive.<ref>{{cite web |url=https://www.rottentomatoes.com/m/dune_part_three |title=99% of critics}}</ref> [[Metacritic]], which uses a [[weighted average]], assigned the film a score of 67 out of 100, based on 60 critics.<ref>https://www.metacritic.com/movie/dune-part-three/</ref>`);
  assert.deepEqual(usual, { critics: 78, meta: 67, rt: "dune_part_three", mc: "dune-part-three" });
  const other = readScores("[[Rotten Tomatoes]], the film holds an approval rating of 90% based on 146 reviews. On [[Metacritic]], it has a score of 80 out of 100. {{Cite Rotten Tomatoes |id=the_debut |type=m}}");
  assert.deepEqual([other.critics, other.meta, other.rt], [90, 80, "the_debut"]);
  const templates = readScores("{{Rotten Tomatoes prose|66|6.5|237}} {{Metacritic film prose|55|40}}");
  assert.deepEqual([templates.critics, templates.meta], [66, 55]);
  const none = readScores("Rotten Tomatoes named it a top film. It earned 40% more than expected.");
  assert.deepEqual([none.critics, none.meta], [undefined, undefined]);
  assert.ok(isFilm(film(""), [2026]));
  assert.ok(!isFilm(film("", "1993|1|1"), [2026, 2025]));
  assert.ok(!isFilm("An album from 2026", [2026]));
});

test("an older film with the same name is skipped", async (t) => {
  const page = (title, content) => ({ title, revisions: [{ slots: { main: { content } } }] });
  const says = (n) => `Rotten Tomatoes, ${n}% of 100 critics' reviews are positive.`;
  t.mock.method(globalThis, "fetch", async () => Response.json({ query: {
    redirects: [{ from: "Club Kid (film)", to: "Club Kid (movie)" }],
    pages: [page("Hexed (film)", film(says(10), "1993|1|1")), page("Hexed (2026 film)", film(says(60))), page("Club Kid (movie)", film(says(98))), { title: "Nope", missing: true }],
  } }));
  const found = await wikipediaScores(["Hexed (2026)", "Club Kid", "Nope"], 2026);
  assert.deepEqual(Object.entries(found).map(([k, v]) => [k, v.critics]), [["Hexed (2026)", 60], ["Club Kid", 98]]);
});

test("a sudden jump waits for a second night", () => {
  const old = { critics: 78, meta: 67, page: "Dune", checked: "2026-12-18" };
  const first = merge(old, { critics: 5, meta: 66, page: "Dune" }, "2026-12-19");
  assert.deepEqual([first.critics, first.meta, first.held], [78, 66, { critics: 5 }]);
  assert.equal(merge(first, { critics: 5, page: "Dune" }, "2026-12-20").critics, 5);
  const back = merge(first, { critics: 79, page: "Dune" }, "2026-12-20");
  assert.deepEqual([back.critics, back.meta, back.held], [79, 66, undefined]);
});
