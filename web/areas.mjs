// Shared listing searches. A hub finds candidate theaters, but only the
// theater's coordinates decide which of the selected areas it belongs to.
export const boroughs = [
  "Manhattan",
  "Brooklyn",
  "Queens",
  "Bronx",
  "Staten Island",
];
export const longIsland = ["Nassau", "Suffolk"];
export const officialNames = new Map([
  ["Manhattan", "New York"],
  ["Brooklyn", "Kings"],
  ["Staten Island", "Richmond"],
]);
const regions = [
  ["10001", 25, boroughs],
  ["11590", 25, ["Nassau"]],
  ["11901", 56, ["Suffolk"]],
  ["10601", 32, ["Rockland", "Westchester"]],
  ["10940", 52, ["Orange", "Sullivan"]],
  ["13753", 50, ["Delaware"]],
  [
    "12207",
    68,
    [
      "Greene",
      "Rensselaer",
      "Albany",
      "Schenectady",
      "Schoharie",
      "Columbia",
      "Montgomery",
    ],
  ],
  ["12601", 58, ["Putnam", "Dutchess", "Ulster"]],
  ["12801", 48, ["Warren", "Washington", "Saratoga"]],
  ["12901", 44, ["Clinton"]],
  ["12983", 86, ["Hamilton", "Franklin", "Essex"]],
  ["13202", 62, ["Onondaga", "Cayuga", "Oswego"]],
  ["13501", 78, ["Herkimer", "Oneida", "Madison", "Fulton", "Otsego"]],
  ["13601", 56, ["Jefferson", "Lewis"]],
  ["13676", 58, ["St. Lawrence"]],
  ["13901", 60, ["Tioga", "Broome", "Chenango"]],
  ["14202", 64, ["Niagara", "Wyoming", "Erie"]],
  ["14604", 66, ["Monroe", "Orleans", "Wayne", "Ontario", "Genesee"]],
  ["14701", 66, ["Chautauqua", "Cattaraugus"]],
  ["14843", 56, ["Yates", "Livingston", "Steuben", "Allegany"]],
  ["14850", 54, ["Schuyler", "Seneca", "Chemung", "Cortland", "Tompkins"]],
];
export const areaNames = regions.flatMap(([, , names]) => names).sort();
export function areaLabel(names) {
  if (names.length === 5 && boroughs.every((b) => names.includes(b)))
    return "All 5 boroughs";
  return names.length > 2
    ? names.slice(0, 2).join(", ") + " +" + (names.length - 2)
    : names.join(", ");
}
export function areaQueries(names) {
  return regions
    .filter(([, , list]) => list.some((n) => names.includes(n)))
    .map(([zip, radius]) => ({ zip, radius }));
}

function inside(rings, x, y) {
  let hit = false;
  for (const ring of rings) {
    let [ax, ay] = ring.at(-1);
    for (const [bx, by] of ring) {
      if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay))
        hit = !hit;
      ax = bx;
      ay = by;
    }
  }
  return hit;
}

export function locateArea(names, data) {
  const selected = names.map((name) => {
    const feature = data.features.find(
      (f) => f.properties.BASENAME === (officialNames.get(name) ?? name),
    );
    const { coordinates, type } = feature.geometry;
    const rings = type === "Polygon" ? coordinates : coordinates.flat();
    let west = 180,
      east = -180,
      south = 90,
      north = -90;
    for (const ring of rings)
      for (const [x, y] of ring) {
        west = Math.min(x, west);
        east = Math.max(x, east);
        south = Math.min(y, south);
        north = Math.max(y, north);
      }
    return { name, rings, west, east, south, north };
  });
  const cache = new Map();
  return (geo) => {
    if (!geo) return;
    const { longitude: x, latitude: y } = geo,
      key = x + "," + y;
    if (!cache.has(key))
      cache.set(
        key,
        selected.find(
          (a) =>
            x >= a.west &&
            x <= a.east &&
            y >= a.south &&
            y <= a.north &&
            inside(a.rings, x, y),
        )?.name,
      );
    return cache.get(key);
  };
}
