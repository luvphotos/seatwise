import { cardPath, shareResponse } from "./preview";
import { assistant, type AssistantEnv } from "./assistant";
import { king, ping, type KingEnv } from "./king";
export { AiBudget } from "./assistant";
interface Env extends AssistantEnv, KingEnv {}
const error = (detail: string, status = 422) =>
  Response.json({ detail }, { status });
const provider = "https://www.fandango.com";
const agent = "MovieSeats/1.0 (https://movieseats.app)";

// Cache only fixed upstream GETs, never a request carrying a user's cookie.
// A manual refresh replaces just one map.
async function data(
  ctx: ExecutionContext,
  origin: string,
  address: string,
  seconds: number,
  refresh = false,
) {
  const url = new URL(address);
  const isMap = url.pathname.startsWith("/napi/seatMap/");
  const cache = caches.default;
  const key = new Request(
    origin + "/__data/v1/" + url.hostname + url.pathname + url.search,
  );
  if (!refresh) {
    const hit = await cache.match(key);
    if (
      hit &&
      Date.now() - Number(hit.headers.get("X-Checked")) < seconds * 1000
    )
      return hit;
  }
  const headers = new Headers({
    "User-Agent": agent,
    Accept: "application/json",
  });
  if (url.origin === provider) {
    headers.set("Referer", provider + (isMap ? "/" : "/movie-theaters"));
    headers.set("X-Requested-With", "XMLHttpRequest");
  }
  const result = await fetch(url, {
    headers,
    redirect: "manual",
    // Listings can be several megabytes, so they get longer than a seat map.
    signal: AbortSignal.timeout(isMap ? 12000 : 25000),
  });
  if (!result.ok) {
    if (isMap) {
      const reason = await result.text();
      // Listings can still call a showing available after it sells out.
      if (reason.includes("PerformanceSoldOut"))
        return Response.json({ seats: [], soldOut: true });
      if (
        [404, 410].includes(result.status) ||
        reason.includes("GeneralAdmissionShowtimeError")
      )
        return Response.json({ seats: [] });
    }
    if (url.hostname === "api.zippopotam.us" && result.status === 404)
      return error("Check the ZIP code and try again.");
    return error("The provider is unavailable. Try again shortly.", 502);
  }
  if (!result.headers.get("content-type")?.includes("json"))
    return error("The provider returned an unexpected response.", 502);
  // Stream the body straight through. The browser processes one date at a time
  // off its main thread, avoiding large JSON parses on the free Worker.
  const response = new Response(result.body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=" + seconds,
      "X-Checked": String(Date.now()),
    },
  });
  ctx.waitUntil(cache.put(key, response.clone()).catch(() => {}));
  return response;
}
async function api(url: URL, ctx: ExecutionContext) {
  const p = url.searchParams;
  const zip = p.get("zip") ?? "";
  switch (url.pathname) {
    case "/api/place":
      if (!/^\d{5}$/.test(zip)) return error("Enter a five-digit ZIP code.");
      return data(
        ctx,
        url.origin,
        "https://api.zippopotam.us/us/" + zip,
        86400,
      );
    // Every date one theater has showtimes, however far ahead.
    case "/api/calendar": {
      const id = p.get("id") ?? "";
      if (!/^[A-Z0-9]{3,10}$/.test(id)) return error("Invalid theater.");
      return data(ctx, url.origin, provider + "/napi/theaterCalendar/" + id, 3600);
    }
    case "/api/theaters":
    case "/api/day": {
      const radius = Number(p.get("radius"));
      const day = url.pathname === "/api/day";
      const date = day ? (p.get("date") ?? "") : "2000-01-01";
      if (
        !/^\d{5}$/.test(zip) ||
        !Number.isInteger(radius) ||
        radius < 1 ||
        radius > 100 ||
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        return error("Check your ZIP code, radius and dates.");
      const range = Math.max(25, Math.min(100, radius * 2));
      return data(
        ctx,
        url.origin,
        provider +
          (day ? "/napi/theaterswithshowtimes" : "/napi/nearbyTheaters") +
          "?zipCode=" +
          zip +
          "&radius=" +
          range +
          "&limit=500" +
          (day ? "&date=" + date : ""),
        // Dates far ahead rarely change, and a search of every date asks for many.
        !day || Date.parse(date) - Date.now() > 14 * 86400000 ? 3600 : 300,
      );
    }
    case "/api/map": {
      const id = p.get("id") ?? "";
      if (!/^v2-[0-9a-f]{64}$/.test(id)) return error("Invalid showtime.");
      return data(
        ctx,
        url.origin,
        provider + "/napi/seatMap/" + id,
        45,
        p.get("refresh") === "1",
      );
    }
    case "/api/zip": {
      const lat = Number(p.get("lat") || NaN),
        lon = Number(p.get("lon") || NaN);
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180))
        return error("Invalid location.");
      const lookup = await data(
        ctx,
        url.origin,
        "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=" +
          lat.toFixed(3) +
          "&lon=" +
          lon.toFixed(3) +
          "&zoom=16",
        86400,
      );
      if (!lookup.ok) return lookup;
      const { address } = await lookup.json<{
        address?: { postcode?: string; country_code?: string };
      }>();
      const code = address?.postcode?.slice(0, 5);
      return address?.country_code === "us" && code && /^\d{5}$/.test(code)
        ? Response.json({ zip: code })
        : error("Enter your US ZIP manually.");
    }
    default:
      return error("Not found.", 404);
  }
}
// The nightly critic scores, kept for a few minutes at each Cloudflare location.
async function scores(env: Env, ctx: ExecutionContext, origin: string) {
  const key = new Request(origin + "/__data/v1/scores");
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const { scores } = await env.AI_BUDGET.getByName("stats").saved();
  const response = Response.json(scores, { headers: { "Cache-Control": "public, max-age=300" } });
  if (Object.keys(scores).length) ctx.waitUntil(caches.default.put(key, response.clone()).catch(() => {}));
  return response;
}
async function handle(request: Request, env: Env, ctx: ExecutionContext) {
  const url = new URL(request.url);
  if (
    url.hostname === "www.movieseats.app" ||
    (url.protocol === "http:" && url.hostname === "movieseats.app")
  ) {
    url.hostname = "movieseats.app";
    url.protocol = "https:";
    return Response.redirect(url.href, 308);
  }
  // Old bookmarks and open sign-in forms should take visitors to the app.
  if (url.pathname === "/login" || url.pathname === "/logout")
    return Response.redirect(url.origin + "/", 303);
  if (url.pathname === "/king" || url.pathname.startsWith("/king/")) return king(request, env, ctx);
  if (url.pathname === "/api/ping") return ping(request, env);
  // Counting must never break or slow an answer.
  if (url.pathname === "/api/assistant")
    return assistant(request, env, (work) => ctx.waitUntil(Promise.resolve().then(work).catch(() => {})));
  if (request.method !== "GET" && request.method !== "HEAD")
    return error("Method not allowed.", 405);
  if (url.pathname === "/api/scores") return scores(env, ctx, url.origin);
  if (url.pathname.startsWith("/api/")) return api(url, ctx);
  if (url.pathname === cardPath || (url.pathname === "/" && (url.searchParams.has("film") || url.searchParams.has("venue"))))
    return shareResponse(request, env.ASSETS, ctx);
  return env.ASSETS.fetch(request);
}
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    let response: Response;
    try {
      response = await handle(request, env, ctx);
    } catch {
      response = error("Unable to reach the provider. Please try again.", 502);
    }
    const route = new URL(request.url).pathname;
    if (response.status >= 500 && /^\/api\/(place|day|map|zip|scores|theaters|calendar)$/.test(route))
      ctx.waitUntil(
        Promise.resolve()
          .then(() => env.AI_BUDGET.getByName("stats").count("error", { map: "Seat map", day: "Showtimes", theaters: "Showtimes", calendar: "Showtimes" }[route.slice(5)] ?? "Location or scores"))
          .catch(() => {}),
      );
    const out = new Response(response.body, response);
    out.headers.set(
      "Cache-Control",
      out.headers.get("content-type")?.includes("text/html")
        ? "private, no-store, no-transform"
        : "private, no-store",
    );
    if (request.headers.get("Cookie")?.includes("__Host-movies="))
      out.headers.append(
        "Set-Cookie",
        "__Host-movies=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict",
      );
    const path = new URL(request.url).pathname;
    if (
      response.ok &&
      (path === cardPath || path === "/movieseats-share.jpg" || path === "/apple-touch-icon.png")
    ) {
      out.headers.set("Cache-Control", "public, max-age=86400");
    }
    if (path.startsWith("/api/")) {
      out.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    } else {
      out.headers.set("X-Robots-Tag", "noindex");
    }
    out.headers.set("X-Content-Type-Options", "nosniff");
    out.headers.set("Referrer-Policy", "same-origin");
    out.headers.set(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://images.fandango.com https://lumiere-a.akamaihd.net https://www.dunemovie.com https://hungergames.movie",
    );
    return out;
  },
  async scheduled(_, env) {
    await env.AI_BUDGET.getByName("stats").automate();
  },
} satisfies ExportedHandler<Env>;
