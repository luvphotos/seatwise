import { colors, drawSymbol, seatSymbol, takenSymbol } from "./seat-icons.mjs";
export const seatColors = {
  chosen: "#118aff",
  ...colors,
  muted: "#292f37",
};

export const bands = [
  { min: 85, name: "Excellent", color: "#33d691" },
  { min: 70, name: "Good", color: "#b7df67" },
  { min: 55, name: "Fair", color: "#ffbd53" },
  { min: 0, name: "Poor", color: "#ff746d" },
];
export const qualityBand = (quality) => bands.find((b) => quality >= b.min);
export function previewFill(seat, chosen) {
  if (seat.status !== "A") return "#33373d";
  return chosen ? "#ffffff" : "#92979e";
}
export function seatFill(s, chosen, heat) {
  if (s.status !== "A") {
    if (s.accessible) return seatColors.unavailableAccess;
    return heat ? seatColors.muted : seatColors.unavailable;
  }
  if (chosen) return seatColors.chosen;
  if (s.accessible) return seatColors.accessible;
  return heat ? qualityBand(s.quality).color : seatColors.available;
}

// Use the original map bounds in the expanded view. Thumbnails crop only empty margins.
const backgrounds = new WeakMap();
export function draw(canvas, r, heat, full = false, group = r.group) {
  const { layout } = r.map,
    seats = layout.seats;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const c = canvas.getContext("2d");
  c.scale(ratio, ratio);
  const preview = !full && !heat;
  const art = full && layout.backgroundSvg;
  const x = art ? 0 : Math.min(...seats.map((s) => s.x)),
    y = art ? 0 : Math.min(...seats.map((s) => s.y));
  const width = art
    ? layout.width
    : Math.max(...seats.map((s) => s.x + s.width)) - x;
  const height = art
    ? layout.height
    : Math.max(...seats.map((s) => s.y + s.height)) - y;
  const pad = full ? 12 : 10,
    top = art ? 10 : 30;
  const scale = Math.min((w - pad * 2) / width, (h - top - pad) / height);
  const dx = (w - width * scale) / 2 - x * scale,
    dy = top + (h - top - pad - height * scale) / 2 - y * scale;
  if (art) {
    let img = backgrounds.get(layout);
    if (!img) {
      img = new Image();
      backgrounds.set(layout, img);
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(art);
    }
    if (!img.complete)
      img.onload = () => {
        if (canvas.isConnected) draw(canvas, r, heat, full, group);
      };
    if (img.naturalWidth) {
      c.globalAlpha = 0.5;
      c.drawImage(img, dx, dy, width * scale, height * scale);
      c.globalAlpha = 1;
    }
  }
  if (!art || !backgrounds.get(layout)?.naturalWidth) {
    c.strokeStyle = preview ? "#656a71" : "#3c78b1";
    c.beginPath();
    c.moveTo(w * 0.25, 12);
    c.quadraticCurveTo(w * 0.5, 4, w * 0.75, 12);
    c.stroke();
    c.textAlign = "center";
    c.fillStyle = preview ? "#92979e" : "#8093a7";
    c.font = "8px system-ui";
    c.fillText("S C R E E N", w / 2, 22);
  }
  if (full)
    canvas.position = (s) =>
      s && {
        x: dx + scale * (s.x + s.width / 2),
        y: dy + scale * (s.y + s.height / 2),
      };
  canvas.locate = (a, b) =>
    seats.find(
      (s) =>
        a >= dx + scale * s.x &&
        a <= dx + scale * (s.x + s.width) &&
        b >= dy + scale * s.y &&
        b <= dy + scale * (s.y + s.height),
    );
  const emblem = full && !heat ? takenSymbol(r.movieTitle) : null;
  for (const s of seats) {
    const chosen = group.includes(s),
      available = s.status === "A";
    const a = dx + scale * s.x,
      b = dy + scale * s.y,
      sw = s.width * scale,
      sh = s.height * scale;
    const symbol = full && seatSymbol(s, heat, emblem);
    const size = Math.min(sw, sh) * 0.82;
    if (!available && symbol && !s.accessible) {
      drawSymbol(c, symbol, a + sw / 2, b + sh / 2, size, ratio);
      continue;
    }
    c.fillStyle = preview ? previewFill(s, chosen) : seatFill(s, chosen, heat);
    if (chosen) {
      c.shadowColor = c.fillStyle;
      c.shadowBlur = 8;
    }
    c.beginPath();
    c.roundRect(
      a + 0.09 * sw,
      b + 0.09 * sh,
      0.82 * sw,
      0.82 * sh,
      Math.min(sw, sh) * 0.19,
    );
    c.fill();
    c.shadowBlur = 0;
    if (chosen) {
      c.strokeStyle = "#ffffff";
      c.lineWidth = Math.min(1.4, sw * 0.11);
      c.stroke();
    }
    if (symbol) {
      drawSymbol(c, symbol, a + sw / 2, b + sh / 2, size, ratio);
    } else if (full && sw > 13 && sh > 10) {
      c.font =
        "600 " +
        Math.min(11, sw / (s.id.length * 0.83), sh * 0.55) +
        "px system-ui";
      c.fillStyle = available ? "#05080b" : "#abb4bd";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(s.id, a + sw / 2, b + sh / 2);
    }
  }
}
