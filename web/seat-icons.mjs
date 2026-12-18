// Movie-specific artwork is separate from the theater's seating data.
// Only apply it to the specific release, never to other films in the series.
const releases = [
  [/^avengers doomsday$/, "avengers"],
  [/^dune (?:part )?(?:three|3|iii)$/, "worm"],
  [/^(?:the )?hunger games sunrise on the reaping$/, "sunrise"],
];
export function takenSymbol(title = "") {
  const name = title
    .toLowerCase()
    .replace(/\s*\(\d{4}\)\s*$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return releases.find(([pattern]) => pattern.test(name))?.[1] ?? "cross";
}

export const colors = {
  available: "#4aa7f6",
  unavailable: "#999ea3",
  accessible: "#0047ba",
  unavailableAccess: "#2a2a2a",
};
export function seatSymbol(seat, hot, emblem) {
  if (seat.type === "companion" || seat.type === "wheelchair") return seat.type;
  if (seat.status !== "A" && !hot) return emblem;
}

function circle(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
}
function cross(c) {
  c.strokeStyle = colors.unavailable;
  c.lineCap = "round";
  c.lineWidth = 14;
  c.beginPath();
  c.moveTo(32, 32);
  c.lineTo(68, 68);
  c.moveTo(32, 68);
  c.lineTo(68, 32);
  c.stroke();
}
function avengers(c, size) {
  c.fillStyle = c.strokeStyle = "#5ac271";
  c.lineWidth = size < 13 ? 9 : 6;
  c.beginPath();
  c.arc(50, 55, 33.5, 2.55, 4.81);
  c.moveTo(62, 24);
  c.arc(50, 55, 33.5, -1.2, 2.0);
  c.stroke();
  c.fill(
    new Path2D(
      "M15 92 L56 8 H68 V59 L57 49 V27 L44 57 H57 V52 L69 63 L57 73 V68 H40 L29 92 Z M57 76 L68 67 V76 Z",
    ),
  );
}
function sunrise(c) {
  c.fillStyle = "#ffc20c";
  c.fill(
    new Path2D(
      "M1 81 L21 74 L5 57 L29 62 L17 32 L41 55 L50 20 L59 55 L80 34 L71 62 L95 57 L79 74 L99 81 Z",
    ),
  );
  c.globalCompositeOperation = "destination-out";
  circle(c, 50, 81, 28);
  c.fill();
  c.globalCompositeOperation = "source-over";
  c.beginPath();
  c.arc(50, 81, 23.5, Math.PI, 2 * Math.PI);
  c.fill();
}
function worm(c) {
  // Concentric ridges and inward teeth, simplified to read at seat size.
  const tau = Math.PI * 2;
  c.translate(50, 50);
  for (const [radius, fill] of [
    [46, "#694831"],
    [43, "#ca9d6a"],
    [37, "#34251e"],
    [34, "#e6d0b3"],
  ]) {
    c.beginPath();
    for (let i = 0; i < 96; i++) {
      const angle = (i * tau) / 96;
      const r =
        radius *
        (1 + 0.06 * Math.cos(4 * angle) + 0.025 * Math.sin(15 * angle));
      c.lineTo(r * Math.cos(angle), r * Math.sin(angle));
    }
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  for (let i = 0; i < 72; i++) {
    c.rotate(tau / 72);
    c.fillStyle = i % 2 ? "#6b513b" : "#37261e";
    c.beginPath();
    c.moveTo(0, -34);
    c.lineTo(-1.5, -8);
    c.lineTo(1.5, -8);
    c.fill();
  }
  circle(c, 0, 0, 11);
  c.fillStyle = "#190f0b";
  c.fill();
}
function wheelchair(c) {
  c.fillStyle = c.strokeStyle = "#fff";
  c.lineWidth = 8;
  c.lineCap = c.lineJoin = "round";
  circle(c, 39, 19, 7);
  c.fill();
  c.beginPath();
  c.arc(42, 65, 22, 0.65, 4.14);
  c.stroke();
  c.stroke(new Path2D("M38 33 L43 59 H64 L77 80 M41 44 H56"));
}
function companion(c) {
  c.save();
  c.translate(40, 18);
  c.scale(0.7, 0.7);
  wheelchair(c);
  c.restore();
  c.fillStyle = c.strokeStyle = "#fff";
  circle(c, 32, 26, 5.5);
  c.fill();
  c.lineWidth = 6;
  c.lineCap = c.lineJoin = "round";
  c.stroke(
    new Path2D(
      "M17 48 L26 37 L39 49 L48 45 M27 39 L24 56 L12 66 M24 55 L34 62 V76",
    ),
  );
}

// Rasterize at the actual device pixel size so thin strokes survive in previews.
// The same small set of tiles is shared across the result grid.
const painters = { cross, avengers, sunrise, worm, wheelchair, companion };
const sprites = new Map();
function sprite(symbol, pixels) {
  const key = symbol + pixels;
  if (!sprites.has(key)) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = pixels;
    const c = tile.getContext("2d");
    c.scale(pixels / 100, pixels / 100);
    painters[symbol](c, pixels);
    sprites.set(key, tile);
  }
  return sprites.get(key);
}
export function drawSymbol(c, symbol, x, y, size, ratio) {
  const pixels = Math.max(1, Math.round(size * ratio));
  c.drawImage(
    sprite(symbol, Math.min(pixels, 128)),
    Math.round(x * ratio - pixels / 2) / ratio,
    Math.round(y * ratio - pixels / 2) / ratio,
    pixels / ratio,
    pixels / ratio,
  );
}
export function drawKey(canvas, emblem) {
  const size = (canvas.width = canvas.height = 48);
  const c = canvas.getContext("2d");
  if (emblem === "wheelchair" || emblem === "companion") {
    c.fillStyle = colors.accessible;
    c.beginPath();
    c.roundRect(0, 0, size, size, 10);
    c.fill();
  }
  drawSymbol(
    c,
    emblem,
    size / 2,
    size / 2,
    emblem === "cross" ? size * 1.5 : size,
    1,
  );
}
