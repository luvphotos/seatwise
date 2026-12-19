// Measurements are stored in meters and shown in feet unless someone picks
// meters in Settings.
let units = "ft";
export const currentUnits = () => units;
export function setUnits(next) {
  units = next === "m" ? "m" : "ft";
}

export function lengthText(meters, places = 1) {
  return (
    meters
      .map((n) =>
        units === "ft" ? Math.round(n * 3.28084) : Number(n.toFixed(places)),
      )
      .join(" × ") + (units === "ft" ? " ft" : " m")
  );
}

// The marker keeps the original number, so open pages can switch units without
// losing the chosen seat or showing.
export const length = (...meters) =>
  `<data data-meters="${meters.join(" ")}">${lengthText(meters)}</data>`;
export function refreshLengths(root) {
  for (const node of root.querySelectorAll("[data-meters]"))
    node.textContent = lengthText(node.dataset.meters.split(" ").map(Number));
}
