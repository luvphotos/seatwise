import { miles } from "./listings.mjs";

// Every US theater showing IMAX 70mm film. The list comes from Time Out's
// August 2026 guide to Dune: Part Three. On Dec 18, 2026, Fandango listed
// IMAX 70mm showtimes for all of them except Chattanooga. Those with `site`
// have no seat maps here, so people check the theater's own site.
// name, place, ZIP, latitude, longitude, site
const theaters = [
  ["Harkins Arizona Mills", "Tempe, AZ", "85282", 33.385, -111.9659],
  ["Regal Hacienda Crossings", "Dublin, CA", "94568", 37.7062, -121.8866],
  ["Regal Irvine Spectrum", "Irvine, CA", "92618", 33.6521, -117.744],
  ["Regal LA Live", "Los Angeles, CA", "90015", 34.0459, -118.2669],
  ["TCL Chinese Theatres", "Hollywood, CA", "90028", 34.1015, -118.341],
  ["Universal Cinema AMC", "Universal City, CA", "91608", 34.1418, -118.359],
  ["Regal Edwards Ontario Palace", "Ontario, CA", "91764", 34.0759, -117.5486],
  ["Esquire IMAX", "Sacramento, CA", "95814", 38.5786, -121.4903],
  ["AMC Metreon 16", "San Francisco, CA", "94103", 37.7845, -122.404],
  ["Cinemark Carefree Circle", "Colorado Springs, CO", "80922", 38.8748, -104.7195],
  ["Regal UA Colorado Center", "Denver, CO", "80222", 39.6802, -104.94],
  ["AutoNation IMAX", "Fort Lauderdale, FL", "33312", 26.1206, -80.148, "https://mods.org/"],
  ["Regal Mall of Georgia", "Buford, GA", "30519", 34.0655, -83.9855],
  ["Cinemark Seven Bridges", "Woodridge, IL", "60517", 41.7641, -88.0667],
  ["IMAX at Indiana State Museum", "Indianapolis, IN", "46204", 39.7689, -86.1699],
  ["Celebration Cinema North", "Grand Rapids, MI", "49525", 43.0005, -85.593],
  ["Brenden Theatres at the Palms", "Las Vegas, NV", "89103", 36.1154, -115.1973],
  ["AMC Lincoln Square 13", "New York, NY", "10023", 40.7752, -73.9817],
  ["Cinemark Tinseltown", "Rochester, NY", "14624", 43.145, -77.7183],
  ["Regal UA King of Prussia", "King of Prussia, PA", "19406", 40.0894, -75.388],
  ["Apple Cinemas Providence Place", "Providence, RI", "02903", 41.8275, -71.4182],
  ["IMAX at Tennessee Aquarium", "Chattanooga, TN", "37402", 35.0558, -85.3111, "https://tnaqua.org/"],
  ["Regal Opry Mills", "Nashville, TN", "37214", 36.2043, -86.6936],
  ["Cinemark Dallas", "Dallas, TX", "75234", 32.9099, -96.8726],
  ["AMC Rivercenter 11", "San Antonio, TX", "78205", 29.4236, -98.4854],
].map(([name, place, zip, latitude, longitude, site]) => ({
  name, place, zip, latitude, longitude, site,
}));

// Water that a straight line would cross but a driver goes around: Lake
// Michigan by way of Gary, and Long Island Sound by way of the Throgs Neck.
const detours = [
  {
    to: "49525",
    from: ([lat, lon]) => lat > 41.7 && lon < -86.9 && lon > -93,
    by: { latitude: 41.6, longitude: -87.3 },
  },
  {
    to: "02903",
    from: ([lat, lon]) => lat < 41.2 && lon > -73.8 && lon < -71.8,
    by: { latitude: 40.8, longitude: -73.79 },
  },
];

export function nearestImax70([lat, lon]) {
  let best;
  for (const theater of theaters) {
    const way = detours.find((d) => d.to === theater.zip && d.from([lat, lon]));
    const distance = way
      ? miles(lat, lon, way.by) +
        miles(way.by.latitude, way.by.longitude, theater)
      : miles(lat, lon, theater);
    if (!best || distance < best.miles) best = { ...theater, miles: distance };
  }
  return best;
}
