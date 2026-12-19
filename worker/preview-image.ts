import bytes from "../.preview/card.bin";
import metrics from "../.preview/glyphs.json";
import type { Preview } from "./preview";
const glyphs: Record<string, number[]> = metrics;
const atlas = new Uint8Array(bytes);
const palette = atlas.subarray(0, 225 * 3);
const stride = 1201; // PNG rows start with one filter byte (zero).
function glyph(size: number, c: string) {
  return glyphs[size + c] ?? glyphs[size + "?"];
}
function lines(title: string) {
  const rows: string[] = [];
  let rest = Array.from(title);
  while (rest.length && rows.length < 2) {
    let n = 0,
      width = 0,
      lastSpace = 0;
    for (const c of rest) {
      width += c === " " ? 20 : glyph(74, c)[2] + 5;
      if (width > 1050) break;
      if (c === " ") lastSpace = n;
      n++;
    }
    if (n < rest.length && lastSpace > n / 2 && !rows.length) n = lastSpace;
    const part = rest.splice(0, n);
    if (rest[0] === " ") rest.shift();
    if (rows.length && rest.length) part.splice(-2, 2, "…");
    rows.push(part.join("").trim());
  }
  return rows;
}

export async function previewImage(p: Preview) {
  const frame = new Uint8Array(stride * 630);
  const strip = p.seats || (p.count === "Showtime" ? 13 : 14);
  const start = palette.length + (strip - 1) * stride * 320;
  frame.set(atlas.subarray(start, start + 130 * stride));
  frame.set(
    atlas.subarray(start + 130 * stride, start + 320 * stride),
    440 * stride,
  );
  function draw(text: string, size: number, baseline: number, shade: number) {
    const side = size + 22;
    let x = 67;
    for (const c of text) {
      if (c === " ") {
        x += Math.round(size * 0.27);
        continue;
      }
      const [offset, left, width] = glyph(size, c);
      if (x + width > 1150) break;
      for (let y = 0; y < side; y++) {
        const source = offset + y * side + left;
        const target = (baseline - size + y) * stride + 1 + x;
        for (let i = 0; i < width; i++) {
          const alpha = atlas[source + i];
          if (alpha) frame[target + i] = shade * 56 + alpha;
        }
      }
      x += width + Math.round(size * 0.07);
    }
  }
  // Metadata always carries the full original title, including scripts
  // outside the small Latin glyph set bundled with the artwork.
  const title = lines(
    [...p.film].every((c) => c === " " || glyphs["74" + c])
      ? p.film
      : "Movie night",
  );
  title.forEach((line, i) =>
    draw(line, 74, title.length === 1 ? 260 : 210 + i * 83, 0),
  );
  draw(p.dates, 37, 363, 1);
  draw(
    [p.area, p.zone].filter(Boolean).join("  ·  ") || "Shared search",
    32,
    417,
    2,
  );
  const stream = new Blob([frame])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  const data = new Uint8Array(await new Response(stream).arrayBuffer());
  return new Blob(
    [
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk(
        "IHDR",
        new Uint8Array([0, 0, 4, 176, 0, 0, 2, 118, 8, 3, 0, 0, 0]),
      ),
      chunk("PLTE", palette),
      chunk("IDAT", data),
      chunk("IEND", new Uint8Array()),
    ],
    { type: "image/png" },
  );
}

// Indexed PNG framing. CompressionStream handles the pixel data.
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i;
});
function chunk(name: string, data: Uint8Array) {
  const out = new Uint8Array(data.length + 12),
    view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(name), 4);
  out.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < out.length - 4; i++)
    crc = (crc >>> 8) ^ crcTable[(crc ^ out[i]) & 255];
  view.setUint32(out.length - 4, ~crc);
  return out;
}
