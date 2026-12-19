// Generate static artwork and type once. The Worker only copies indexed pixels.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
const resolve = createRequire(import.meta.url).resolve;
await initWasm(await readFile(resolve("@resvg/resvg-wasm/index_bg.wasm")));
const font = await readFile(
  resolve("@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf"),
);
function render(svg) {
  const renderer = new Resvg(svg, {
    font: { fontBuffers: [font], defaultFontFamily: "Inter" },
  });
  const image = renderer.render();
  const pixels = image.pixels.slice();
  image.free();
  renderer.free();
  return pixels;
}
function artwork(p) {
  const chairs = [];
  for (let i = 0; i < 14; i++) {
    const active =
      i >= Math.floor((14 - p.seats) / 2) &&
      i < Math.floor((14 - p.seats) / 2) + p.seats;
    const x = 64 + i * 78,
      y = 503 + Math.round(0.5 * (i - 6.5) ** 2);
    chairs.push(`<g transform="translate(${x} ${y})">
      <rect x="7" y="0" width="52" height="47" rx="11" fill="${active ? "url(#blue)" : "#203149"}" stroke="${active ? "#7cc7ff" : "#354963"}" stroke-width="2"/>
      <path d="M1 32h10v16h44V32h10v22q0 5-5 5H6q-5 0-5-5z" fill="${active ? "#388bff" : "#334764"}"/>
      <rect x="14" y="36" width="38" height="9" rx="4" fill="${active ? "#94daff" : "#415671"}"/></g>`);
  }
  const text = (x, y, size, s, color = "#f7faff") =>
    `<text x="${x}" y="${y}" font-family="Inter" font-weight="700" font-size="${size}" fill="${color}">${s}</text>`;
  return `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="blue" x2="0%" y2="100%"><stop stop-color="#45b4ff"/><stop offset="1" stop-color="#065de3"/></linearGradient></defs>
  <rect width="1200" height="630" fill="#071426"/>
  <g transform="translate(66 54) scale(1.6)"><rect width="34" height="34" rx="10" fill="#0867ed"/><path fill="white" d="M9 16V9Q9 6 12 6H22Q25 6 25 9V16H22V19H12V16ZM6 17H10V21H24V17H28V24H26V27H23V24H11V27H8V24H6Z"/></g>
  ${text(137, 94, 37, "MovieSeats")}
  <rect x="932" y="49" width="201" height="64" rx="32" fill="#0c3264" stroke="#2662a8" stroke-width="2"/>
  <g text-anchor="middle">${text(1032, 92, 32, p.count, "#a2d7ff")}</g>
  <path d="M66 483Q600 423 1134 483" fill="none" stroke="#375779" stroke-width="3"/>
  ${chairs.join("")}</svg>`;
}

const directory = ".preview";
await mkdir(directory, { recursive: true });
const palette = [[7, 20, 38]];
for (const rgb of [
  [247, 250, 255],
  [105, 186, 255],
  [198, 213, 236],
  [44, 138, 255],
]) {
  for (let i = 1; i <= 56; i++)
    palette.push(
      rgb.map((v, j) =>
        Math.round(palette[0][j] + ((v - palette[0][j]) * i) / 56),
      ),
    );
}
const cache = new Map();
function color(r, g, b) {
  const key = r * 65536 + g * 256 + b;
  if (cache.has(key)) return cache.get(key);
  let index = 0,
    min = Infinity;
  for (const [i, [x, y, z]] of palette.entries()) {
    const d = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2;
    if (d < min) {
      min = d;
      index = i;
    }
  }
  cache.set(key, index);
  return index;
}
const pixels = [Buffer.from(palette.flat())];
for (let seats = 1; seats <= 14; seats++) {
  const rgba = render(
    artwork(seats > 12
      ? { seats: 14, count: seats === 13 ? "Showtime" : "Theater" }
      : { seats, count: seats + (seats === 1 ? " seat" : " seats") }),
  );
  const strip = Buffer.alloc(1201 * 320);
  for (let y = 0; y < 320; y++)
    for (let x = 0; x < 1200; x++) {
      const i = ((y < 130 ? y : y + 310) * 1200 + x) * 4;
      strip[y * 1201 + 1 + x] = color(rgba[i], rgba[i + 1], rgba[i + 2]);
    }
  pixels.push(strip);
}
const chars =
  Array.from({ length: 224 }, (_, i) => String.fromCharCode(i + 32)).join("") +
  "…–—‘’“”";
const glyphs = {};
let offset = pixels.reduce((n, b) => n + b.length, 0);
for (const size of [74, 37, 32]) {
  const letters = Array.from(chars).filter(
    (c) => c.trim() && !/[\x7f-\x9f]/.test(c),
  );
  const side = size + 22;
  const svg = letters
    .map(
      (c, i) =>
        `<text font-family="Inter" font-weight="700" font-size="${size}" x="${(i % 16) * side + 7}" y="${Math.floor(i / 16) * side + size}">&#${c.codePointAt(0)};</text>`,
    )
    .join("");
  const width = 16 * side;
  const rgba = render(
    `<svg width="${width}" height="${Math.ceil(letters.length / 16) * side}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`,
  );
  letters.forEach((c, i) => {
    const mask = Buffer.alloc(side * side);
    let left = side,
      right = 0;
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const alpha =
          rgba[
            ((Math.floor(i / 16) * side + y) * width + (i % 16) * side + x) *
              4 +
              3
          ];
        if (alpha) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          mask[y * side + x] = Math.round((alpha * 56) / 255);
        }
      }
    if (left > right) return;
    glyphs[size + c] = [offset, left, right - left + 1];
    pixels.push(mask);
    offset += mask.length;
  });
}
await writeFile(directory + "/card.bin", Buffer.concat(pixels));
await writeFile(directory + "/glyphs.json", JSON.stringify(glyphs));
