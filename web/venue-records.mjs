import { miles } from "./listings.mjs";

// Keep venue metadata once per cinema, out of individual seat results and AI context.
export function venueRecords(theaters, place, radius) {
  const rows = [];
  for (const t of theaters ?? []) {
    if (!t.geo || !t.name || t.isOpen === false || t.isTemporarilyClosed)
      continue;
    const distance = place
      ? miles(place.latitude, place.longitude, t.geo)
      : null;
    if (place && !(distance <= radius)) continue;
    const path = t.theaterPageUrl;
    rows.push({
      id: t.id,
      name: t.name,
      address: t.fullAddress,
      area: t.area,
      city: t.city,
      state: t.state,
      miles: place ? Math.round(distance * 10) / 10 : null,
      amenities: (t.amenities ?? []).map((a) => a.name).filter(Boolean),
      phone: t.phone,
      url:
        typeof path === "string" && /^\/[a-z0-9-]+\/theater-page$/i.test(path)
          ? "https://www.fandango.com" + path
          : "",
    });
  }
  return rows;
}
