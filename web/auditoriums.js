import { guideRows } from "./theater-guide.mjs";
import { catalog } from "./room-catalog.mjs";
import { viewReason, viewModes } from "./room-model.mjs";
import { hallSeats, matchChart } from "./hall-model.mjs";
import { openSeats } from "./live-map.mjs";
import { length } from "./units.mjs";
import { draw, bands, qualityBand, seatColors } from "./maps.js?v=5";

const key = (r) => String(r.room ?? "imax");
const base = (v) => "#theaters/" + v.slug + "/rooms";
const label = (r) => (r.room ? "Room " + r.room : r.format);
const size = (r) => length(...r.screen);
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
 ${r.geometry ? "<b>Seat map</b>" : ""}${icon("chevron-right", 17)}</a>`,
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
 ${rows.map((x) => `<div class="${x.score === max ? "arBest" : ""}"><strong>${x.label}</strong><span><i style="width:${x.score}%"></i>${x.score}</span><span>${length(x.meters)}</span><span>${Math.round(x.span)}°</span><span>${Math.round(x.tilt)}°</span></div>`).join("")}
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
  dates,
  showsOn,
  link,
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
 ${hero ? `<a class="arHero" href="${base(v)}/${key(hero)}"><div><b>ROOM ${hero.room} &nbsp; / &nbsp; SEAT MAP</b><h2>IMAX 70mm</h2><span>View the seat map ${icon("arrow-up-right", 18)}</span></div></a>` : ""}
 ${roomLinks(v, esc, icon)}</section>`;
    return;
  }
  const rows = guideRows(r);
  root.innerHTML = `<section class="vg ar">${crumbs}<p>${esc(v.name)}</p><h1>${heading}</h1>
 <div class="arFacts"><span><strong>${size(r)}</strong>Screen</span><span><strong>${r.seats}</strong>Listed positions</span>${rows.length ? `<span><strong>${rows.length}</strong>Rows</span>` : ""}
 ${r.geometry ? "<span><strong>1.43:1</strong>IMAX 70mm capable</span><span><strong>Laser</strong>Digital IMAX</span>" : ""}</div>
 ${r.geometry ? viewer(date, dates) : ""}
 <div class="arColumns"><div>${rowGuide(rows)}</div><div>${compare(r, esc)}
 <section><h2>About the data</h2>
 ${
   r.geometry
     ? `<p>The December 18, 2026 seating chart has 520 positions including eight wheelchair spaces. The linked guide lists a different layout. We use the chart for seating and estimate row spacing, elevation and sightlines. The screen is treated as flat.</p>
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
      showsOn,
      link,
    });
}

const film = (s) => s.movieTitle.replace(/ \(\d{4}\)$/, "");
const dayName = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
const options = (items, chosen) =>
  items
    .map(
      ([value, text]) =>
        `<option value="${value}" ${value === chosen ? "selected" : ""}>${text}</option>`,
    )
    .join("");
function viewer(date, dates) {
  return `<div class="arViewer"><div class="arStage"><div class="arPlan">
 <div class="arBar"><h2>Seat map</h2><div class="segments" role="group" aria-label="Map colors"><button data-heat="1">Seat quality</button><button data-heat="0">Availability</button></div></div>
 <div class="segments viewModes" role="group" aria-label="Heat map shows">${viewModes.map(([k, t]) => `<button data-mode="${k}">${t}</button>`).join("")}</div>
 <div class="map arMap"><canvas aria-label="Seat map for this auditorium. Use Go to a seat to look one up."></canvas></div>
 <div class="legend arKey"></div><p class="arNote" role="status"></p></div>
 <div class="arSide"><form class="arTimes"><h2>Showtime</h2>
 <label>Day<select name="day">${options(
   dates.map((d) => [d, dayName(d)]),
   date,
 )}</select></label>
 <label>Time<select name="show"></select></label>
 <p class="arFeedback" role="status"></p><div class="arBook"></div></form>
 <form class="arGo"><input aria-label="Go to a seat" placeholder="Go to a seat, e.g. J21" maxlength="6" required><button>Go</button></form><div class="arInspect" aria-live="polite"></div>
 </div></div></div>`;
}
function mount(el, r, { v, esc, checkShowing, inspect, showsOn, link }) {
  const controller = new AbortController();
  const imax = (s) => (s.formats ?? [s.format]).find((f) => /^IMAX\b/i.test(f));
  const $ = (s) => el.querySelector(".ar" + s);
  const seats = hallSeats(r),
    canvas = $("Map").firstElementChild;
  // The same seats in the form our seat map draws. Unknown seats count as open
  // until a showing is checked.
  const plan = seats.map((s) => ({
    id: s.id,
    type: s.wheelchair ? "wheelchair" : s.companion ? "companion" : "regular",
    accessible: s.wheelchair || s.companion,
    status: "A",
    view: s.view,
    quality: s.view.scores.overall,
    x: s.x - 0.28,
    y: s.y,
    width: 0.56,
    height: 0.72,
  }));
  let shows = [],
    chart = null,
    live = null,
    selected = seats.findIndex((s) => s.id === "K21"),
    heat = true,
    mode = "overall",
    closed = false;
  const input = $("Go").querySelector("input");
  $("Go").onsubmit = (e) => {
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
    center();
  };
  input.oninput = () => input.setCustomValidity("");
  const times = $("Times"),
    fields = times.elements,
    say = (text) => ($("Feedback").textContent = text);
  function list(next) {
    shows = next.filter(imax);
    fields.show.disabled = !shows.length;
    fields.show.innerHTML = shows.length
      ? '<option value="">Choose a time</option>' +
        shows
          .map(
            (s, i) =>
              `<option value="${i}">${esc(s.displayTime)} · ${esc(film(s))} · ${esc(imax(s))}</option>`,
          )
          .join("")
      : "<option>None left</option>";
    if (!shows.length) say("No IMAX showtimes left this day. Try another day.");
  }
  list(v.shows);
  times.onsubmit = (e) => e.preventDefault();
  // Only the latest choice counts if someone switches before a map arrives.
  let turn = 0;
  times.onchange = async (e) => {
    const now = ++turn,
      stale = () => closed || now !== turn;
    live = chart = null;
    heat = true;
    say("");
    $("Book").innerHTML = "";
    render();
    if (e.target === fields.day) {
      const day = fields.day.value;
      fields.show.innerHTML = "<option>Loading…</option>";
      fields.show.disabled = true;
      try {
        const next = await showsOn(day);
        if (!stale()) list(next);
      } catch {
        if (stale()) return;
        fields.show.innerHTML = "<option>Unavailable</option>";
        say("Couldn’t load that day. Choose another day, then try again.");
      }
      return;
    }
    const show = shows[fields.show.value];
    if (!show) return;
    say("Loading the seat map…");
    try {
      const result = await checkShowing(show, controller.signal);
      if (stale()) return;
      // Sold-out showings come without a map, but this room's seats are known.
      if (result.soldOut) {
        live = result;
        chart = new Map(seats.map((s) => [s.id, { status: "R" }]));
        heat = false;
        say("This showing is sold out.");
        render();
        return;
      }
      const seen = matchChart(r, seats, result.map);
      if (!seen) {
        say(
          "This showing uses a different layout, so here’s its own seat map.",
        );
        inspect(result);
        return;
      }
      live = result;
      chart = seen;
      heat = false;
      say(openSeats(result.map.layout.seats));
      $("Book").innerHTML = link(show);
      render();
    } catch {
      if (!stale()) {
        fields.show.value = "";
        say("Couldn’t load this showing. Please try again.");
      }
    }
  };
  function details() {
    const s = seats[selected],
      v = s.view,
      off = Math.round(Math.abs(v.side));
    const access = s.wheelchair
      ? "Wheelchair space · "
      : s.companion
        ? "Companion seat · "
        : "";
    const open = chart
      ? plan[selected].status === "A"
        ? "Available · "
        : "Taken · "
      : "";
    return `<div class="arScore"><strong>${s.id}</strong><b>${v.scores.overall}<small> / 100 · ${qualityBand(v.scores.overall).name}</small></b></div>
 <p>${open}${access}${viewReason(v)}</p>
 <dl>${[
   ["To the screen", length(v.meters)],
   ["Screen fills", Math.round(v.span) + "°"],
   ["Look up", Math.round(v.top) + "°"],
   ["Off center", off ? off + "° " + (v.side < 0 ? "left" : "right") : "None"],
 ]
   .map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`)
   .join("")}</dl>`;
  }
  function paint() {
    draw(
      canvas,
      { map: { layout: { seats: plan } }, movieTitle: live?.movieTitle ?? "" },
      heat && mode,
      true,
      [],
    );
    // Ring the seat whose details are showing.
    const spot = canvas.position?.(plan[selected]);
    if (!spot) return;
    const c = canvas.getContext("2d");
    c.strokeStyle = "#ffffff";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(spot.x, spot.y, Math.max(8, canvas.clientWidth / 75), 0, 2 * Math.PI);
    c.stroke();
  }
  function render() {
    plan.forEach((s) => (s.status = chart ? chart.get(s.id).status : "A"));
    if (!chart) heat = true;
    for (const b of el.querySelectorAll("[data-heat],[data-mode]")) {
      const { heat: h, mode: m } = b.dataset;
      const on = m ? m === mode : !!+h === heat;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on);
      // There's no availability to show until a showing is checked.
      if (h === "0") b.disabled = !chart;
    }
    el.querySelector(".viewModes").hidden = !heat;
    $("Inspect").innerHTML = details();
    $("Note").textContent = live
      ? `${film(live)} · ${dayName(live.date)} · ${live.displayTime}`
      : "How good the view is from every seat. Pick a showtime to see what’s open.";
    const key = heat
      ? bands.map(({ name, color, min }, i) => [
          color,
          `${name} ${i ? min + "–" + (bands[i - 1].min - 1) : min + "+"}`,
        ])
      : [[seatColors.available, "Available"]];
    $("Key").innerHTML =
      key.map(([c, l]) => `<span style="--c:${c}">${l}</span>`).join("") +
      (chart ? `<i>${heat ? "Faded seats" : "The rest"} are taken</i>` : "");
    paint();
  }
  // On a phone the map is wider than the screen, so bring the seat into view.
  function center() {
    const spot = canvas.position?.(plan[selected]);
    if (spot) $("Map").scrollLeft = spot.x - $("Map").clientWidth / 2;
  }
  function select(i) {
    selected = i;
    render();
  }
  canvas.onclick = (e) => {
    const i = plan.indexOf(canvas.locate?.(e.offsetX, e.offsetY));
    if (i >= 0) select(i);
  };
  canvas.onpointermove = (e) => {
    if (e.pointerType === "touch") return;
    const i = plan.indexOf(canvas.locate?.(e.offsetX, e.offsetY));
    canvas.style.cursor = i < 0 ? "" : "pointer";
    if (i >= 0 && i !== selected) select(i);
  };
  el.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.heat) heat = d.heat === "1";
    else if (d.mode) mode = d.mode;
    else return;
    render();
  };
  render();
  center();
  const observer = new ResizeObserver(paint);
  observer.observe(canvas);
  return () => {
    closed = true;
    controller.abort();
    observer.disconnect();
  };
}
