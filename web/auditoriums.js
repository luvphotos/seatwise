import { guideRows } from "./theater-guide.mjs";
import { catalog } from "./room-catalog.mjs";
import { viewReason, viewModes } from "./room-model.mjs";
import { hallSeats, seatColor, bestGroup, matchChart } from "./hall-model.mjs";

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
  dates,
  showsOn,
  party,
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
 ${hero ? `<a class="arHero" href="${base(v)}/${key(hero)}"><div><b>ROOM ${hero.room} &nbsp; / &nbsp; INTERACTIVE 3D</b><h2>IMAX 70mm</h2><span>Explore the auditorium ${icon("arrow-up-right", 18)}</span></div></a>` : ""}
 ${roomLinks(v, esc, icon)}</section>`;
    return;
  }
  const rows = guideRows(r);
  root.innerHTML = `<section class="vg ar">${crumbs}<p>${esc(v.name)}</p><h1>${heading}</h1>
 <div class="arFacts"><span><strong>${size(r)}</strong>Screen · ${r.screen.map((n) => Math.round(n * 3.281)).join(" × ")} ft</span><span><strong>${r.seats}</strong>Listed positions</span>${rows.length ? `<span><strong>${rows.length}</strong>Rows</span>` : ""}
 ${r.geometry ? "<span><strong>1.43:1</strong>IMAX 70mm capable</span><span><strong>Laser</strong>Digital IMAX</span>" : ""}</div>
 ${r.geometry ? viewer(date, dates, party()) : ""}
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
      dates,
      showsOn,
      party,
      link,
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
const dayName = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
const wishes = [
  ["overall", "Best overall"],
  ["comfort", "Easy on the neck"],
  ["immersion", "Biggest picture"],
  ["subtitles", "Reading subtitles"],
  ["aisle", "End of a row"],
];
const options = (items, chosen) =>
  items
    .map(
      ([value, text]) =>
        `<option value="${value}" ${value === chosen ? "selected" : ""}>${text}</option>`,
    )
    .join("");
function viewer(date, dates, party) {
  return `<div class="arViewer">
 ${buttons("camera", cameras)}
 <div class="arStage"><div class="arBox"><div class="arCanvas"></div><div class="arMap" hidden></div>
 <div class="arSplit" hidden></div><div class="arTip" hidden></div><div class="arOverlay"><button data-option="light" aria-pressed="false">Dim lights</button><button data-option="measure" aria-pressed="false">Dimensions</button></div>
 <div class="arNav"><button data-zoom="1" aria-label="Zoom in">+</button><button data-zoom="-1" aria-label="Zoom out">−</button><button data-zoom="0">Reset</button></div></div>
 <div class="arSide"><form class="arFinder"><h2>Find seats</h2>
 <div><label>Day<select name="day">${options(
   dates.map((d) => [d, dayName(d)]),
   date,
 )}</select></label>
 <label>Seats<select name="count">${options(
   Array.from({ length: 10 }, (_, i) => [i + 1, i + 1]),
   Math.min(10, Math.max(1, party)),
 )}</select></label></div>
 <label>Showtime<select name="show"></select></label>
 <label>What matters most<select name="wish">${options(wishes)}</select></label>
 <button class="arSubmit">Find seats</button>
 <p class="arFeedback" role="status"></p><div class="arFound" hidden><span></span><button type="button" data-option="open">Open seat map</button></div></form>
 <form class="arGo"><input aria-label="Go to a seat" placeholder="Go to a seat, e.g. J21" maxlength="6" required><button>Go</button></form><div class="arInspect" aria-live="polite"></div>
 <div class="arStep"><button data-step="-1" aria-label="Previous seat">←</button><button data-option="pov">View from seat</button><button data-step="1" aria-label="Next seat">→</button></div>
 <button data-option="pin">Compare this seat</button><div class="arPinned"></div></div></div>
 <p class="arNote" role="status"></p>
 <div class="arSettings"><div><h3>Seat colors</h3>${buttons("mode", modes)}<div class="arLegend"></div></div><div><h3>Picture ratio</h3>${buttons(
   "ratio",
   ratios.map((a) => [a, a.toFixed(2) + ":1"]),
 )}</div></div>
 </div>`;
}
function mount(el, r, { v, esc, checkShowing, inspect, date, showsOn, link }) {
  const controller = new AbortController();
  const imax = (s) => (s.formats ?? [s.format]).find((f) => /^IMAX\b/i.test(f));
  let shows = [],
    group = [],
    chart = null,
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
  };
  input.oninput = () => input.setCustomValidity("");
  const finder = $("Finder"),
    fields = finder.elements,
    say = (text) => ($("Feedback").textContent = text);
  // Seats found for one showing say nothing about another.
  function forget() {
    live = chart = null;
    group = [];
    if (mode === "available") mode = "plain";
    el.querySelector("[data-mode=available]")?.remove();
    $("Found").hidden = true;
    say("");
  }
  function list(next) {
    shows = next.filter(imax);
    fields.show.innerHTML =
      (shows.length > 1 ? '<option value="any">Any showtime</option>' : "") +
      shows
        .map(
          (s, i) =>
            `<option value="${i}">${esc(s.displayTime)} · ${esc(s.movieTitle.replace(/ \(\d{4}\)$/, ""))} · ${esc(imax(s))}</option>`,
        )
        .join("");
    fields.show.disabled = $("Submit").disabled = !shows.length;
    if (!shows.length) {
      fields.show.innerHTML = "<option>None left</option>";
      say("No IMAX showtimes left this day. Try another day.");
    }
  }
  list(v.shows);
  finder.onchange = async (e) => {
    forget();
    render();
    if (e.target !== fields.day) return;
    const day = fields.day.value;
    fields.show.innerHTML = "<option>Loading…</option>";
    fields.show.disabled = $("Submit").disabled = true;
    try {
      const next = await showsOn(day);
      if (!closed && day === fields.day.value) {
        date = day;
        list(next);
        render();
      }
    } catch {
      if (closed || day !== fields.day.value) return;
      fields.show.innerHTML = "<option>Unavailable</option>";
      say("Couldn’t load that day. Pick it again to retry.");
    }
  };
  finder.onsubmit = async (e) => {
    e.preventDefault();
    if (finder.hasAttribute("aria-busy")) return;
    const any = fields.show.value === "any",
      count = +fields.count.value,
      wish = fields.wish.value;
    const choices = any ? shows : [shows[fields.show.value]];
    forget();
    render();
    finder.setAttribute("aria-busy", "true");
    for (const f of fields) f.disabled = true;
    try {
      let best, other, failure, checked;
      for (const [i, show] of choices.entries()) {
        say(
          any
            ? `Checking showtime ${i + 1} of ${choices.length}…`
            : "Checking open seats…",
        );
        let result;
        try {
          result = await checkShowing(show, controller.signal, {
            includeUnmatched: true,
          });
        } catch (err) {
          failure = err;
          continue;
        } finally {
          if (closed) return;
        }
        const seen = matchChart(r, seats, result.map);
        if (!seen) {
          other ??= result;
          continue;
        }
        const found = bestGroup(seats, wish, count, seen);
        checked ??= { result, seen, show };
        if (found && !(best?.found.value >= found.value))
          best = { result, seen, show, found };
      }
      if (!best && !checked) {
        if (!other) throw failure;
        say(
          "This showing uses a different layout, so here’s its own seat map.",
        );
        inspect(other);
        return;
      }
      const pick = best ?? checked;
      live = pick.result;
      chart = pick.seen;
      group = best?.found.group ?? [];
      mode = "available";
      el.querySelector("[data-mode=access]").insertAdjacentHTML(
        "afterend",
        '<button data-mode="available">Availability</button>',
      );
      $("Found").hidden = any && !best;
      $("Found").firstElementChild.innerHTML = best ? link(best.show) : "";
      if (best) {
        selected = group[0];
        if (camera === "seat") camera = "orbit";
        const view = Math.min(
          ...group.map((i) => seats[i].view.scores.overall),
        );
        say(
          group.map((i) => seats[i].id).join(" + ") +
            (count > 1 ? " are" : " is") +
            ` open at ${best.show.displayTime}, view ${view}/100.` +
            (view < 40
              ? " That’s a poor view, but the best match left. Another day may be better."
              : "") +
            (failure ? " Some showtimes couldn’t be checked." : ""),
        );
      } else
        say(
          (count > 1
            ? `No ${count} seats together${wish === "aisle" ? " at the end of a row" : ""}`
            : "No open seats like that") +
            (any ? " on this day" : "") +
            (failure ? ", but some showtimes couldn’t be checked." : ".") +
            (any
              ? " Try another day or fewer seats."
              : " Try another showtime or fewer seats."),
        );
      render();
    } catch {
      if (!closed) say("Couldn’t check this showing. Please try again.");
    } finally {
      finder.removeAttribute("aria-busy");
      for (const f of fields) f.disabled = false;
    }
  };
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
        : "Use Find seats for live availability.");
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
          b.dataset.found = group.includes(i);
          b.setAttribute("aria-pressed", i === selected);
        });
    } else
      model?.update({
        pin,
        group,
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
    if (d.option === "open") return inspect(live);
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
