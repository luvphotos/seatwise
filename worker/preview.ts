import { sharedVenue } from "../web/venue-share.mjs";
import { previewImage } from "./preview-image";

const labels = new Map([
  ["center", "Center"],
  ["back", "Back rows"],
  ["aisle", "Aisle"],
  ["custom", "Custom zone"],
  ["nearby", "Near center"],
]);

const date = (day: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const value = new Date(day + "T12:00:00Z");
  if (!Number.isFinite(value.getTime()) || !value.toISOString().startsWith(day))
    return;
  return value.toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
};
export function previewInfo(url: URL) {
  const p = url.searchParams;
  if (p.has("venue")) {
    const link = sharedVenue(url.search);
    if (!link) return;
    const film = link.film?.replace(/\s+\(\d{4}\)$/, "") || link.venue;
    const dates = [date(link.day), link.at].filter(Boolean).join(" · ");
    const area = link.show ? link.venue : link.address;
    const summary = dates + " · " + area;
    const count = link.show ? "Showtime" : "Theater";
    return {
      film,
      dates,
      area,
      zone: "",
      seats: 0,
      count,
      summary,
      title: film + " · " + (link.at || "Showtimes"),
      caption:
        summary +
        (link.show
          ? ". Open the seat map to check availability."
          : ". See movies and showtimes."),
    };
  }
  const film = p
    .get("film")
    ?.replace(/\s+\(\d{4}\)$/, "")
    .trim();
  const day = p.get("day") || "",
    through = p.get("through") ?? day;
  const a = date(day),
    b = date(through);
  const seats = Number(p.get("seats")),
    area = p.get("area") || "";
  if (
    !film ||
    film.length > 500 ||
    /[\x00-\x1f<>\u202a-\u202e\u2066-\u2069]/u.test(film) ||
    !a ||
    !b ||
    through < day ||
    !Number.isInteger(seats) ||
    seats < 1 ||
    seats > 12 ||
    !/^[a-zA-Z ,+0-9-]{0,55}$/.test(area)
  )
    return;
  const dates = day === through ? a : through === "2099-12-31" ? "From " + a : a + " – " + b;
  const count = seats + (seats === 1 ? " seat" : " seats");
  const zone = labels.get(p.get("zone") || "") || "";
  const title = film + " · " + count;
  const summary = [dates, area, zone].filter(Boolean).join(" · ");
  return {
    film,
    seats,
    count,
    dates,
    area,
    zone,
    title,
    summary,
    caption:
      summary + ". Open to check current showtimes and seat availability.",
  };
}
export type Preview = NonNullable<ReturnType<typeof previewInfo>>;
export const cardPath = "/search-card.png";

export async function shareResponse(
  request: Request,
  assets: Fetcher,
  ctx: ExecutionContext,
) {
  const url = new URL(request.url);
  const info = previewInfo(url);
  if (url.pathname === cardPath) {
    if (!info) return new Response(null, { status: 404 });
    const headers = {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
    };
    if (request.method === "HEAD") return new Response(null, { headers });
    const key = new Request(url.href);
    const hit = await caches.default.match(key);
    if (hit) return hit;
    const response = new Response(await previewImage(info), { headers });
    ctx.waitUntil(caches.default.put(key, response.clone()).catch(() => {}));
    return response;
  }
  if (!info) return assets.fetch(request);
  const html = await assets.fetch(new Request(url.origin + "/", request));
  // Local Workers can omit the preview port from request.url.
  const local = url.hostname === "localhost" && !url.port;
  const image = local
    ? cardPath + url.search
    : new URL(cardPath + url.search, url.origin).href;
  const canonical = local ? url.pathname + url.search : url.href;
  const rewrite = new HTMLRewriter();
  const properties: Record<string, string> = {
    url: canonical,
    title: info.title,
    description: info.caption,
    image,
    "image:type": "image/png",
    "image:alt": info.title + " · " + info.summary,
  };
  for (const [property, value] of Object.entries(properties)) {
    rewrite.on('meta[property="og:' + property + '"]', {
      element(el) {
        el.setAttribute("content", value);
      },
    });
  }
  rewrite.on('link[rel="canonical"]', {
    element(el) {
      el.setAttribute("href", canonical);
    },
  });
  rewrite.on('meta[name="description"]', {
    element(el) {
      el.setAttribute("content", info.caption);
    },
  });
  rewrite.on("title", {
    element(el) {
      el.setInnerContent(info.title + " · MovieSeats");
    },
  });
  return rewrite.transform(html);
}
