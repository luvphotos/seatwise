// The owner's private page. Nothing here is served without the password, which
// is the Worker secret ADMIN_PASSWORD.
import type { AiBudget } from "./assistant";
import type { Ping } from "./stats";

export interface KingEnv {
  ADMIN_PASSWORD?: string;
  AI_BUDGET: DurableObjectNamespace<AiBudget>;
  ASSETS: Fetcher;
}
const bytes = new TextEncoder();
const cookie = "__Host-king";
const month = 30 * 86_400;
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (n) => n.toString(16).padStart(2, "0")).join("");
async function sign(secret: string, text: string) {
  const key = await crypto.subtle.importKey("raw", bytes.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, bytes.encode(text)));
}
// Comparing signatures of both sides takes the same time however close a guess is.
async function same(secret: string, a: string, b: string) {
  const [x, y] = await Promise.all([sign(secret, "same:" + a), sign(secret, "same:" + b)]);
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return !difference;
}
async function signedIn(request: Request, secret: string) {
  const value = request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-king=(\d{10})\.([0-9a-f]{64})(?:;|$)/);
  return !!value && +value[1] > Date.now() / 1000 && same(secret, value[2], await sign(secret, "king:" + value[1]));
}
const door = (note = "", status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MovieSeats</title><script src="/theme.js"></script><link rel="stylesheet" href="/king.css"></head>
<body class="door"><form method="post" action="/king"><h1>MovieSeats</h1><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required autofocus><button class="primary">Open</button>${note && `<p role="alert">${note}</p>`}</form></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
const visitor = async (request: Request, secret: string) =>
  sign(secret, "visitor:" + (request.headers.get("CF-Connecting-IP") || "local"));

export async function king(request: Request, env: KingEnv, ctx: ExecutionContext) {
  const url = new URL(request.url);
  const secret = env.ADMIN_PASSWORD?.trim();
  if (!secret) return door("No password is set yet.", 503);
  const post = request.method === "POST";
  if (post && request.headers.get("Origin") !== url.origin) return door("Open this page again.", 403);
  if (!post && request.method !== "GET" && request.method !== "HEAD") return door("", 405);
  const stats = env.AI_BUDGET.getByName("stats");
  const go = (value: string, age: number) =>
    new Response(null, {
      status: 303,
      headers: { Location: "/king", "Set-Cookie": `${cookie}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict` },
    });

  if (!(await signedIn(request, secret))) {
    if (url.pathname !== "/king") return new Response("Sign in first.", { status: 401 });
    if (!post) return door();
    if (Number(request.headers.get("content-length")) > 2000) return door("That password isn’t right.", 400);
    // Counted before checking, so many guesses at once can't slip through.
    const who = await visitor(request, secret);
    if (!(await stats.knock(who))) return door("Too many tries. Wait 15 minutes.", 429);
    const given = String((await request.formData()).get("password") ?? "").trim();
    if (!(await same(secret, given, secret))) return door("That password isn’t right.", 403);
    await stats.welcome(who);
    const until = Math.floor(Date.now() / 1000) + month;
    return go(until + "." + (await sign(secret, "king:" + until)), month);
  }
  switch (url.pathname) {
    case "/king":
      return post ? go("", 0) : env.ASSETS.fetch(new Request(url.origin + "/king", { headers: request.headers }));
    case "/king/data": {
      const days = Number(url.searchParams.get("days"));
      const [data, budget] = await Promise.all([
        stats.dashboard([1, 7, 30].includes(days) ? days : 7),
        env.AI_BUDGET.getByName("site").usage(),
      ]);
      return Response.json({ ...data, budget });
    }
    case "/king/run":
      if (!post) break;
      return Response.json({ started: await stats.automate() });
  }
  return new Response("Not found.", { status: 404 });
}

// What a browser may report. Anything else is dropped.
const pages = ["Home", "Explore", "AI search", "Saved", "Theaters", "Theater", "Room"];
const kinds = ["movie", "theater", "format", "ticket"];
const label = (v: unknown) =>
  typeof v === "string" && /^[^\x00-\x1f<>]{1,80}$/u.test(v.trim()) ? v.trim() : "";
export function readPing(body: unknown, request: Request): Ping | undefined {
  if (!body || typeof body !== "object") return;
  const b = body as Record<string, unknown>;
  if (typeof b.tab !== "string" || !/^[0-9a-f-]{36}$/.test(b.tab) || !pages.includes(b.page as string)) return;
  const first = (b.first ?? {}) as Record<string, unknown>;
  const { country, region } = (request.cf ?? {}) as { country?: string; region?: string };
  return {
    tab: b.tab,
    page: b.page as string,
    view: b.view === true,
    first: { day: first.day === true, week: first.week === true, month: first.month === true, ever: first.ever === true },
    phone: b.phone === true,
    // A state or a country is as close as this gets.
    area: (country === "US" ? region : country) || "Unknown",
    events: (Array.isArray(b.events) ? b.events.slice(0, 10) : []).flatMap((e): [string, string][] =>
      Array.isArray(e) && kinds.includes(e[0]) && label(e[1]) ? [[e[0], label(e[1])]] : []),
  };
}
export async function ping(request: Request, env: KingEnv) {
  if (request.method !== "POST" || request.headers.get("Origin") !== new URL(request.url).origin)
    return new Response(null, { status: 403 });
  const text = await request.text();
  let body;
  try {
    if (text.length < 3000) body = readPing(JSON.parse(text), request);
  } catch {}
  if (!body) return new Response(null, { status: 400 });
  await env.AI_BUDGET.getByName("stats").ping(body);
  return new Response(null, { status: 204 });
}
