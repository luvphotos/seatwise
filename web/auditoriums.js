import { guideRows } from "./theater-guide.mjs";
import { catalog } from "./room-catalog.mjs";
import { viewReason, viewModes } from "./room-model.mjs";
import {
  hallSeats,
  seatColor,
  bestPosition,
  matchChart,
} from "./hall-model.mjs";

const key = (r) => String(r.room ?? "imax");
const base = (v) => "#theaters/" + v.slug + "/rooms";
const label = (r) => (r.room ? "Room " + r.room : r.format);
const size = (r) => r.screen.join(" × ") + " m";
const badge = (r) =>
  `<span class="formatBadges"><span class="badge" data-format="${r.format}">${r.format}</span></span>`;
const ordered = (v) => [...v.rooms].sort((a, b) => a.room - b.room);
export function roomLinks(v, esc, icon, compact = false) {
  const rooms = ordered(v);
  const list = compact ? rooms.filter((r) => r.format !== "Standard") : rooms;
  return `<div class="arCards">${list
    .map(
      (r) => `<a href="${base(v)}/${key(r)}">
 <div><strong>${label(r)}</strong> ${r.room ? badge(r) : ""}</div>
 <span>${size(r)} · ${r.seats} positions</span>
 ${r.geometry ? "<b>Explore in 3D</b>" : ""}${icon("chevron-right", 17)}</a>`,
    )
    .join("")}</div>
 ${compact ? `<a class="link" href="${base(v)}">View all auditoriums (${rooms.length}) ${icon("chevron-right", 15)}</a>` : ""}`;
}
function compare(r, esc) {
  const choices = catalog
    .filter((p) => p !== r)
    .sort((a, b) => b.screen[0] - a.screen[0]);
  return `<section class="arCompare"><h2>Compare screens</h2><p>Width and height at the same scale</p>
 <div class="arScale"></div><div class="arChoices">${choices.map((p, i) => `<button data-compare="${i}" aria-pressed="${i === 0}">${esc(p.venue)} · ${label(p)} ${p.room ? p.format : ""}</button>`).join("")}</div></section>`;
}
function comparison(node, r, idx, esc) {
  const other = catalog
    .filter((p) => p !== r)
    .sort((a, b) => b.screen[0] - a.screen[0])[idx];
  node.innerHTML = [r, other]
    .map(
      (p) =>
        `<div><i style="width:${(p.screen[0] / Math.max(r.screen[0], other.screen[0])) * 100}%;aspect-ratio:${p.screen[0] / p.screen[1]}"></i><strong>${size(p)}</strong><span>${esc(p.venue)} · ${label(p)}</span></div>`,
    )
    .join("");
}
function rowGuide(rows) {
  if (!rows.length)
    return "<p>Row measurements aren’t available for this room yet.</p>";
  const max = Math.max(...rows.map((x) => x.score));
  return `<section class="arRows"><h2>Where to sit</h2>
 <p>Best estimated center views in ${rows
   .filter((x) => x.score === max)
   .map((x) => "row " + x.label)
   .join(", ")}. Scores are out of 100.</p>
 <div><b>Row</b><b>View</b><b>Distance</b><b>Width</b><b>Tilt</b></div>
 ${rows.map((x) => `<div class="${x.score === max ? "arBest" : ""}"><strong>${x.label}</strong><span><i style="width:${x.score}%"></i>${x.score}</span><span>${x.meters.toFixed(1)} m</span><span>${Math.round(x.span)}°</span><span>${Math.round(x.tilt)}°</span></div>`).join("")}
 <p>Estimates from each row’s center. Width is the angle across the screen. Tilt is the angle up or down to its center.</p></section>`;
}
export function showRooms({
  root,
  v,
  id,
  icon,
  esc,
  checkShowing,
  inspect,
  date,
}) {
  const r = v.rooms.find((p) => key(p) === id);
  const back = `#theaters/${v.slug}`;
  const heading = r
    ? label(r) + (r.room ? " · " + r.format : "")
    : "Auditoriums";
  document.title = heading + " · " + v.name + " · MovieSeats";
  const crumbs = `<div class="vgCrumbs"><a href="${r ? base(v) : back}">${icon("chevron-left")}${r ? "All auditoriums" : esc(v.name)}</a><a href="${back}">Showtimes ${icon("chevron-right")}</a></div>`;
  if (!r) {
    const hero = v.rooms.find((p) => p.geometry);
    root.innerHTML = `<section class="vg ar">${crumbs}<h1>Auditoriums</h1><p>${esc(v.name)} · ${v.rooms.length} documented ${v.rooms.length === 1 ? "screen" : "screens"}</p>
 ${hero ? `<a class="arHero" href="${base(v)}/${key(hero)}"><div><b>ROOM ${hero.room} &nbsp; / &nbsp; INTERACTIVE 3D</b><h2>IMAX 70mm</h2><span>Explore the auditorium ${icon("arrow-up-right", 18)}</span></div></a>` : ""}
 ${roomLinks(v, esc, icon)}</section>`;
    return;
  }
  const rows = guideRows(r);
  root.innerHTML = `<section class="vg ar">${crumbs}<p>${esc(v.name)}</p><h1>${heading}</h1>
 <div class="arFacts"><span><strong>${size(r)}</strong>Screen · ${r.screen.map((n) => Math.round(n * 3.281)).join(" × ")} ft</span><span><strong>${r.seats}</strong>Listed positions</span>${rows.length ? `<span><strong>${rows.length}</strong>Rows</span>` : ""}
 ${r.geometry ? "<span><strong>1.43:1</strong>IMAX 70mm capable</span><span><strong>Laser</strong>Digital IMAX</span>" : ""}</div>
 ${r.geometry ? viewer() : ""}
 <div class="arColumns"><div>${rowGuide(rows)}</div><div>${compare(r, esc)}
 <section><h2>About the data</h2>
 ${
   r.geometry
     ? `<p>The December 18, 2026 seating chart has 520 positions including eight wheelchair spaces. The linked guide lists a different layout. We use the chart for seating and estimate row spacing, elevation and sightlines. The screen is modeled flat. Speakers, walls and lighting are illustrative.</p>
 <p>Projection depends on the showing. <a class="link" target="_blank" rel="noopener" href="https://www.imax.com/news/one-battle-after-another-in-imax">70mm listing ↗</a> · <a class="link" href="https://www.imax.com/theatre/amc-lincoln-square-13-imax" target="_blank" rel="noopener">IMAX amenities ↗</a></p>`
     : "<p>Listed dimensions and capacity may differ from the current seating chart.</p>"
 }
 <a class="link" href="${esc(r.source)}" target="_blank" rel="noopener">Screen data ↗</a></section></div></div></section>`;
  const scale = root.querySelector(".arScale");
  comparison(scale, r, 0, esc);
  root.querySelector(".arChoices").onclick = (e) => {
    const btn = e.target.closest("[data-compare]");
    if (!btn) return;
    for (const b of btn.parentElement.children)
      b.setAttribute("aria-pressed", b === btn);
    comparison(scale, r, +btn.dataset.compare, esc);
  };
  if (r.geometry)
    return mount(root.querySelector(".arViewer"), r, {
      v,
      esc,
      checkShowing,
      inspect,
      date,
    });
}

const modes = [
  ["plain", "Upholstery"],
  ...viewModes,
  ["access", "Accessibility"],
];
const cameras = [
  ["orbit", "Orbit"],
  ["top", "Overhead"],
  ["side", "Side"],
  ["screen", "Screen POV"],
  ["seat", "Seat POV"],
  ["map", "2D map"],
];
const ratios = [1.43, 1.9, 1.85, 2.39];
function buttons(name, items) {
  return `<div class="arTools" role="group" aria-label="${name}">${items.map(([k, t], i) => `<button data-${name}="${k}" aria-pressed="${i === 0}">${t}</button>`).join("")}</div>`;
}
function viewer() {
  return `<div class="arViewer">
 ${buttons("camera", cameras)}
 <div class="arStage"><div class="arBox"><div class="arCanvas"></div><div class="arMap" hidden></div>
 <div class="arSplit" hidden></div><div class="arTip" hidden></div><div class="arOverlay"><button data-option="light" aria-pressed="false">Dim lights</button><button data-option="measure" aria-pressed="false">Dimensions</button></div>
 <div class="arNav"><button data-zoom="1" aria-label="Zoom in">+</button><button data-zoom="-1" aria-label="Zoom out">−</button><button data-zoom="0">Reset</button></div></div>
 <aside><form class="arFind"><input aria-label="Find a seat" placeholder="Seat ID, e.g. J21" maxlength="6" required><button>Go</button></form><div class="arInspect" aria-live="polite"></div>
 <div class="arStep"><button data-step="-1" aria-label="Previous seat">←</button><button data-option="pov">View from seat</button><button data-step="1" aria-label="Next seat">→</button></div>
 <button data-option="pin">Compare this seat</button><div class="arPinned"></div></aside></div>
 <p class="arNote" role="status"></p>
 <div class="arPicks"><h3>Find a seat</h3><div class="arTools"><button data-pick="overall">Best overall</button><button data-pick="comfort">Comfort</button><button data-pick="immersion">Immersion</button><button data-pick="subtitles">Subtitles</button><button data-pick="pair">Two together</button><button data-pick="aisle">Row end</button></div></div>
 <div class="arShows"></div><p class="arFeedback" role="status"></p>
 <div class="arSettings"><div><h3>Seat colors</h3>${buttons("mode", modes)}<div class="arLegend"></div></div><div><h3>Picture ratio</h3>${buttons(
   "ratio",
   ratios.map((a) => [a, a.toFixed(2) + ":1"]),
 )}</div></div>
 </div>`;
}
function mount(el, r, { v, esc, checkShowing, inspect, date }) {
  const controller = new AbortController();
  const shows = v.shows.filter((s) =>
    (s.formats ?? [s.format]).some((f) => /^IMAX\b/i.test(f)),
  );
  let chart = null,
    live = null;

  const $ = (s) => el.querySelector(".ar" + s);
  let seats = hallSeats(r),
    selected = seats.findIndex((s) => s.id === "K21"),
    pin = null,
    mode = "plain",
    camera = "orbit",
    ratio = 1.43,
    light = false,
    measure = false,
    model,
    closed = false,
    failed = false;
  const input = $("Find").querySelector("input");
  $("Find").onsubmit = (e) => {
    e.preventDefault();
    const index = seats.findIndex(
      (s) => s.id === input.value.trim().toUpperCase(),
    );
    if (index < 0) {
      input.setCustomValidity("Enter a seat on this chart, such as K21.");
      input.reportValidity();
      return;
    }
    input.value = "";
    select(index);
  };
  input.oninput = () => input.setCustomValidity("");
  if (shows.length)
    $("Shows").innerHTML =
      `<h3>Check availability · ${new Date(date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</h3><div class="arTools">${shows.map((s, i) => `<button data-live="${i}">${esc(s.movieTitle)} · ${esc(s.displayTime)} · ${esc(s.formats?.find((f) => /^IMAX/i.test(f)) || "IMAX")}</button>`).join("")}</div><button hidden data-option="open">Open live seat map</button>`;
  async function fetchChart(index) {
    if ($("Shows").hasAttribute("aria-busy")) return;
    $("Shows").setAttribute("aria-busy", "true");
    $("Feedback").textContent = "Checking the seating chart…";
    try {
      const result = await checkShowing(shows[index], controller.signal, {
        includeUnmatched: true,
      });
      if (closed) return;
      const next = matchChart(r, seats, result.map);
      if (!next) {
        $("Feedback").textContent =
          "This layout differs from the model. Opening the actual seat map.";
        inspect(result);
        return;
      }
      live = result;
      chart = next;
      mode = "available";
      const open = el.querySelector("[data-option=open]");
      open.hidden = false;
      if (!el.querySelector("[data-mode=available]"))
        el.querySelector("[data-mode=access]").insertAdjacentHTML(
          "afterend",
          '<button data-mode="available">Availability</button>',
        );
      for (const b of el.querySelectorAll("[data-live]"))
        b.setAttribute("aria-pressed", b.dataset.live === index);
      $("Feedback").textContent =
        "Availability checked at " +
        new Date().toLocaleTimeString() +
        ". Select the showtime again to refresh.";
      render();
    } catch {
      if (!closed)
        $("Feedback").textContent =
          "Couldn’t load this showing. Please try again.";
    } finally {
      $("Shows").removeAttribute("aria-busy");
    }
  }
  function details(i) {
    const s = seats[i],
      v = s.view;
    return `<div class="arScore"><strong>${s.id}</strong><b>${v.scores.overall}<small> / 100</small></b></div>
 <p>${chart ? (chart.get(s.id).status === "A" ? "Available · " : "Unavailable · ") : ""}${s.wheelchair ? "Wheelchair space · " : s.companion ? "Companion · " : ""}${viewReason(v)}</p>
 <dl>${[
   ["Screen distance", v.meters.toFixed(1) + " m"],
   ["Horizontal view", Math.round(v.span) + "°"],
   ["Tilt to center", Math.round(v.tilt) + "°"],
   ["Tilt to top", Math.round(v.top) + "°"],
   [
     "Off center",
     Math.abs(v.side).toFixed(1) + "° " + (v.side < 0 ? "left" : "right"),
   ],
 ]
   .map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`)
   .join("")}</dl>`;
  }
  function hover(i, x, y, speaker = false) {
    const t = $("Tip");
    t.hidden = i == null && !speaker;
    if (t.hidden) return;
    const s = seats[i];
    t.innerHTML = speaker
      ? "Speaker · illustrative placement"
      : `<b>${s.id} · ${s.view.scores.overall}/100</b><br>${s.view.meters.toFixed(1)} m · ${Math.round(s.view.span)}° wide · ${Math.round(s.view.tilt)}° tilt`;
    t.style.left =
      Math.max(4, Math.min(x + 10, $("Box").clientWidth - t.offsetWidth - 4)) +
      "px";
    t.style.top = Math.max(4, y - t.offsetHeight - 14) + "px";
  }
  function select(i) {
    selected = i;
    $("Feedback").textContent = "";
    hover();
    render();
  }
  function render() {
    const flat = camera === "map";
    $("Split").hidden = camera !== "seat" || pin === null;
    if (!$("Split").hidden)
      $("Split").innerHTML =
        `<span>${seats[pin].id}</span><span>${seats[selected].id}</span>`;
    $("Canvas").hidden = flat;
    $("Map").hidden = !flat;
    $("Overlay").hidden = $("Nav").hidden = flat;
    for (const b of el.querySelectorAll(
      "[data-camera],[data-mode],[data-ratio]",
    )) {
      const d = b.dataset;
      b.setAttribute(
        "aria-pressed",
        d.camera === camera || d.mode === mode || +d.ratio === ratio,
      );
      if (d.camera) b.disabled = failed && d.camera !== "map";
    }
    el.querySelector("[data-option=pov]").disabled = failed;
    $("Inspect").innerHTML = details(selected);
    $("Pinned").innerHTML = pin === null ? "" : details(pin);
    el.querySelector("[data-option=pin]").textContent =
      pin === null ? "Compare this seat" : "Clear comparison";
    $("Note").textContent =
      (failed
        ? "3D unavailable on this device. "
        : flat
          ? ""
          : !model
            ? "Loading 3D… "
            : camera === "orbit"
              ? "Drag to rotate. "
              : "") +
      "Select a position to inspect its estimated view. " +
      (live
        ? live.movieTitle + " · " + live.displayTime + " · " + date
        : "Open a showtime for live availability.");
    $("Legend").innerHTML = (
      mode === "available"
        ? [
            ["#50baff", "Available"],
            ["#444956", "Unavailable"],
          ]
        : mode === "plain"
          ? []
          : mode === "access"
            ? [
                ["#44caff", "Wheelchair"],
                ["#c997ff", "Companion"],
              ]
            : [
                ["#f57676", "0–39"],
                ["#f5ac55", "40–59"],
                ["#9986e8", "60–79"],
                ["#49afee", "80–94"],
                ["#3ae4be", "95–100"],
              ]
    )
      .map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`)
      .join("");
    if (flat) {
      if (!$("Map").children.length)
        $("Map").innerHTML =
          `<div>SCREEN</div>${seats.map((s, i) => `<button aria-label="${s.id}" data-seat="${i}" style="left:${50 + s.x * 3.9}%;top:${12 + s.i * 6.9}%"></button>`).join("")}`;
      $("Map")
        .querySelectorAll("button")
        .forEach((b, i) => {
          b.style.background = seatColor(seats[i], mode, chart);
          b.dataset.pin = i === pin;
          b.setAttribute("aria-pressed", i === selected);
        });
    } else
      model?.update({
        pin,
        chart,
        seats,
        selected,
        mode,
        camera,
        ratio,
        light,
        measure,
      });
  }
  $("Map").onpointermove = (e) => {
    const i = e.target.dataset.seat;
    const rect = $("Box").getBoundingClientRect();
    hover(i, e.clientX - rect.left, e.clientY - rect.top);
  };
  $("Box").onpointerleave = () => hover();
  el.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    hover();
    if (d.pick || d.step || d.seat || d.ratio || d.option === "pin")
      $("Feedback").textContent = "";
    if (d.live) return fetchChart(d.live);
    if (d.option === "open") return inspect(live);
    if (d.pick) {
      const best = bestPosition(seats, d.pick, chart);
      if (best === null) {
        $("Feedback").textContent = "No matching seats for this showing.";
        return;
      }
      selected = best;
      pin = d.pick === "pair" ? best + 1 : null;
      $("Feedback").textContent =
        b.textContent +
        " · " +
        seats[best].id +
        (pin !== null ? " + " + seats[pin].id : "") +
        (chart ? " · availability checked" : " · estimated view only");
    }
    if (d.camera) camera = d.camera;
    if (d.mode) mode = d.mode;
    if (d.ratio) {
      ratio = +d.ratio;
      seats = hallSeats(r, ratio);
    }
    if (d.step) selected = (selected + +d.step + seats.length) % seats.length;
    if (d.seat) selected = +d.seat;
    if (d.zoom) return model?.zoom(+d.zoom);
    if (d.option === "pin") {
      pin = pin === null ? selected : null;
      if (pin !== null) selected = selected ? selected - 1 : 1;
    }
    if (d.option === "pov") camera = "seat";
    if (d.option === "light") b.setAttribute("aria-pressed", (light = !light));
    if (d.option === "measure")
      b.setAttribute("aria-pressed", (measure = !measure));
    render();
  };
  render();
  const modulePath = "./hall-3d.js";
  import(modulePath)
    .then(({ createHall }) => {
      if (closed) return;
      model = createHall($("Canvas"), seats, select, hover, $("Split"));
      render();
    })
    .catch((err) => {
      if (closed) return;
      console.warn("3D preview unavailable", err);
      failed = true;
      camera = "map";
      render();
    });
  return () => {
    closed = true;
    controller.abort();
    model?.dispose();
  };
}
