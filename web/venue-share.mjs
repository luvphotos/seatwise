// Only the venue's public address goes into these links, never the search origin.
export function venueQuery(venue, day, show) {
  const p = new URLSearchParams({
    venue: venue.name,
    address: venue.address,
    day,
  });
  if (show) {
    p.set("show", show.id);
    p.set("film", show.movieTitle);
    p.set("at", show.displayTime);
  }
  return p.toString();
}

export function sharedVenue(search) {
  const p = new URLSearchParams(search);
  if (!p.has("venue")) return null;
  const venue = p.get("venue"),
    address = p.get("address"),
    day = p.get("day");
  const zip = address?.match(/\b(\d{5})(?:-\d{4})?\s*(?:,?\s*USA)?$/i)?.[1];
  const show = p.get("show"),
    film = p.get("film"),
    at = p.get("at");
  const safe = (s) =>
    s && s.length <= 500 && !/[\x00-\x1f<>\u202a-\u202e\u2066-\u2069]/u.test(s);
  if (
    !safe(venue) ||
    !safe(address) ||
    !zip ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    return null;
  if (
    (p.has("show") || p.has("at") || p.has("film")) &&
    (!/^v2-[a-f0-9]{64}$/.test(show) ||
      !safe(film) ||
      !/^(?:[1-9]|1[0-2]):[0-5]\d [AP]M$/.test(at))
  )
    return null;
  return { venue, address, zip, day, show, film, at };
}

export function isSharedShowing(link, s) {
  return (
    !!link?.show &&
    link.show === s.id &&
    link.day === s.date &&
    link.at === s.displayTime &&
    link.film === s.movieTitle &&
    link.venue === s.name &&
    link.address === s.address
  );
}
