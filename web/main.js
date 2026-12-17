import { formatGroups, matchesFormats, popular } from "./formats.mjs";
import {
  initFilters,
  showSection,
  syncSchedule,
  markAdvanced,
} from "./filters.js";
import { inWindow, preferredLabels } from "./priorities.mjs";
import { prepare, rank, roomScore } from "./ranking.mjs";
import { draw, seatColors } from "./maps.js";
const $ = (id) => document.getElementById(id),
  all = (s) => [...document.querySelectorAll(s)];
const icon = (name, size = 17) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><use href="/icons.svg#' +
  name +
  '"/></svg>';
all("[data-i]").forEach((e) => (e.outerHTML = icon(e.dataset.i)));
const theme = $("theme");
theme.value = document.documentElement.dataset.theme;
function showThemeIcon() {
  $("themeIcon").innerHTML = icon(
    { dark: "moon", light: "sun", system: "monitor" }[theme.value],
  );
}
showThemeIcon();
theme.onchange = () => {
  document.documentElement.dataset.theme = theme.value;
  localStorage.setItem("theme", theme.value);
  showThemeIcon();
};
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const option = (label, value = label) =>
  '<option value="' + esc(value) + '">' + esc(label) + "</option>";
const unique = (arr) => [...new Set(arr)];
const title = (t) => t.replace(/ \(\d{4}\)$/, "");
const day = (d) =>
  new Date(d + "T12:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
const today = new Date().toLocaleDateString("sv-SE");
const stored = (k, d) =>
  JSON.parse(localStorage.getItem(k) ?? JSON.stringify(d));
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const button = (id, label, svg, active = false) =>
  '<button type="button" class="icon ' +
  (active ? "active" : "") +
  '" data-action="' +
  id +
  '" title="' +
  label +
  '" aria-label="' +
  label +
  '">' +
  icon(svg) +
  "</button>";
const weights = [
  "Seat quality",
  "Auditorium",
  "Less crowded",
  "Distance",
  "Preferences",
];
const views = ["Grid", "List", "Table", "Calendar", "Compare"];
const checks = {
  access: "Exclude wheelchair & companion seats",
  sides: "No unavailable neighbors",
  front: "Clear in front",
  behind: "Clear behind",
  heated: "Require heated seating",
};
$("checks").innerHTML = Object.entries(checks)
  .map(
    ([id, label]) =>
      '<label><input type="checkbox" id="' +
      id +
      '" ' +
      (id === "access" ? "checked" : "") +
      ">" +
      label +
      "</label>",
  )
  .join("");
$("weights").innerHTML = weights
  .map(
    (w, i) =>
      "<label>" +
      w +
      '<input type="number" min="0" max="100" id="w' +
      i +
      '" value="' +
      [35, 20, 10, 10, 25][i] +
      '"></label>',
  )
  .join("");
$("views").innerHTML = views
  .map((v, i) =>
    button(
      v,
      v,
      ["layout-grid", "list", "table-2", "calendar-days", "columns-2"][i],
    ),
  )
  .join("");
let catalog = [],
  zone = "anywhere",
  cells = Array(192).fill(0),
  view = stored("view", "Grid"),
  heat = false,
  page = 1,
  onlySaved = false;
if (view === "Compare") view = "Grid";
let results = [],
  candidates = [],
  maps = new Map(),
  prefs = {},
  activeShow,
  listingKey = "",
  request,
  sequence = 0,
  message = "",
  busy = false,
  place = "",
  pending = false;
const bookmarks = stored("bookmarks", {}),
  favorites = new Set(Object.keys(bookmarks)),
  compare = new Set(),
  hidden = new Set(),
  pins = new Set();
$("savedCount").textContent = favorites.size;
$("cols").value = stored("cols", 3);
$("zip").value = stored("zip", "10001");
$("radius").value = stored("radius", "5");
if (!$("radius").value) $("radius").value = "5";
$("start").min = $("end").min = $("start").value = $("end").value = today;
const brand = (s) =>
  s.name.match(
    /^(AMC|Regal|Cinemark|Alamo Drafthouse|Showcase|Harkins|Marcus|B&B|Landmark)\b/i,
  )?.[0] || "Other";
const selected = (id) => all("#" + id + " .active").map((e) => e.textContent);
function chipButtons(values) {
  return values
    .map((v) => '<button type="button">' + esc(v) + "</button>")
    .join("");
}
function toggleChips(id) {
  $(id).onclick = (e) => {
    if (e.target.tagName === "BUTTON") {
      e.target.classList.toggle("active");
      labels();
      if (id === "formats") applyFormats();
    }
  };
}
toggleChips("brands");
toggleChips("formats");
$("moreFormats").onclick = () => {
  const expanded = $("formats").classList.toggle("expanded");
  $("moreFormats").setAttribute("aria-expanded", expanded);
  $("moreFormats").textContent = expanded ? "Fewer formats" : "More formats";
};
function labels() {
  const t = all("#theaters :checked").length;
  $("pickTheater").textContent = t
    ? t + (t === 1 ? " location selected" : " locations selected")
    : "Choose locations";
  $("clearFormats").hidden = !selected("formats").length;
  all("#brands button,#formats button").forEach((b) =>
    b.setAttribute("aria-pressed", b.classList.contains("active")),
  );
}
$("clearFormats").onclick = () => {
  all("#formats .active").forEach((b) => b.classList.remove("active"));
  labels();
  applyFormats();
};
$("includeBackups").onchange = applyFormats;
let formatTimer;
function applyFormats() {
  clearTimeout(formatTimer);
  reprioritize();
  formatTimer = setTimeout(() => {
    if (listingKey === key() && $("filters").checkValidity())
      search(false, false, true);
  }, 250);
}
const preferenceHits = new Map();
function priorityOrder(a, b) {
  return preferenceHits.get(b.id).length - preferenceHits.get(a.id).length;
}
function priorityTag(show) {
  const labels = preferenceHits.get(show.id);
  if (!labels?.length) return "";
  return (
    '<div class="priorityTag">' +
    icon("arrow-up", 13) +
    "<span>" +
    esc(labels.join(" · ")) +
    "</span></div>"
  );
}

function updatePriority() {
  const options = {
    date: $("preferredDate").value,
    start: $("earliest").value,
    end: $("latest").value,
    formats: selected("formats"),
  };
  const hasTime = Boolean(options.start || options.end);
  const invalid = options.end && options.start > options.end;
  $("latest").setCustomValidity(
    invalid ? "Choose an end time after the start time." : "",
  );
  const total =
    Number(Boolean(options.date)) +
    Number(hasTime) +
    Number(options.formats.length > 0);
  for (const [id, enabled] of [
    ["strictTime", hasTime],
    ["includeBackups", options.formats.length > 0],
  ]) {
    $(id).parentElement.hidden = !enabled;
    if (!enabled) $(id).checked = false;
  }
  document
    .querySelector('[aria-controls="priorities"]')
    .classList.toggle(
      "hasChoices",
      Boolean(total) || $("start").value !== today || $("end").value !== today,
    );
  $("clearPriority").hidden = !total;
  preferenceHits.clear();
  for (const show of candidates)
    preferenceHits.set(show.id, preferredLabels(show, options));
  const full = candidates.filter(
    (s) => preferenceHits.get(s.id).length === total,
  ).length;
  $("priorityHint").textContent = invalid
    ? "Choose an end time after the start time."
    : !total
      ? ""
      : full
        ? full +
          " of " +
          candidates.length +
          " current showtimes fit all priorities before seat checks."
        : "No current showtimes fit every priority. Try different dates or adjust your filters.";
  page = 1;
}
function reprioritize() {
  updatePriority();
  if (activeShow) render();
}
$("preferredDate").onchange = () => {
  const date = $("preferredDate").value;
  if (
    date &&
    $("start").value === $("end").value &&
    $("preferredDate").checkValidity()
  ) {
    $("start").value = $("end").value = date;
    syncSchedule();
    listings().catch(() => {});
  }
  reprioritize();
};
for (const id of ["earliest", "latest"]) $(id).oninput = reprioritize;
function clearPriority() {
  $("preferredDate").value = $("earliest").value = $("latest").value = "";
  $("strictTime").checked = $("includeBackups").checked = false;
  for (const b of all("#formats button.active")) {
    b.classList.remove("active");
    b.setAttribute("aria-pressed", "false");
  }
  $("clearFormats").hidden = true;
  reprioritize();
}
$("clearPriority").onclick = () => {
  clearPriority();
  applyFormats();
};
updatePriority();
function choices() {
  const rows = catalog.filter((s) => s.movieTitle === $("movie").value);
  $("brands").innerHTML = chipButtons(unique(rows.map(brand)));
  const groups = formatGroups(rows);
  const offered = groups.flatMap(([, tags]) => tags);
  const missing = popular.filter((tag) => !offered.includes(tag));
  $("missingFormats").textContent =
    missing.length && rows.length
      ? "Not listed within " +
        $("radius").value +
        " mi for these dates: " +
        missing.join(", ") +
        "."
      : "";
  $("moreFormats").hidden = groups.length < 2;
  $("formats").innerHTML = groups
    .map(
      ([name, tags]) =>
        '<div role="group" aria-label="' +
        name +
        '"><small>' +
        name +
        '</small><div class="chips">' +
        chipButtons(tags) +
        "</div></div>",
    )
    .join("");

  $("theaters").innerHTML = unique(rows.map((s) => s.name))
    .sort()
    .map(
      (n) =>
        '<label><input type="checkbox" value="' +
        esc(n) +
        '">' +
        esc(n) +
        "</label>",
    )
    .join("");
  labels();
  updatePriority();
}
$("theaters").onchange = labels;
$("movie").onchange = choices;
const key = () =>
  new URLSearchParams(
    Object.fromEntries(
      ["zip", "radius", "start", "end"].map((k) => [k, $(k).value]),
    ),
  ).toString();
async function api(path, body, signal) {
  const res = await fetch("/api/" + path, {
    signal,
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!res.ok) {
    const d = (await res.json()).detail;
    throw Error(typeof d === "string" ? d : "Check your search filters.");
  }
  return res;
}
let loading,
  listingTime = 0;
async function listings(initial = false) {
  const k = key();
  if (k === listingKey && Date.now() - listingTime < 300000) return;
  if (loading?.key === k) return loading.task;
  const old = $("movie").value;
  const previous = {
    brands: selected("brands"),
    formats: selected("formats"),
    includeBackups: $("includeBackups").checked,
    theaters: all("#theaters :checked").map((t) => t.value),
  };
  $("go").disabled = true;
  $("missingFormats").textContent = "";
  $("movie").innerHTML = option("Loading movies…", "");
  const task = (async () => {
    try {
      const data = await (await api("shows?" + k)).json();
      if (k !== key()) return;
      catalog = data.shows;
      place = data.place;
      listingKey = k;
      listingTime = Date.now();
      $("quick").dataset.ready = data.ai ? "yes" : "no";
      const movies = unique(catalog.map((s) => s.movieTitle)).sort();
      $("movie").innerHTML =
        movies.map((m) => option(title(m), m)).join("") ||
        option("No movies nearby", "");
      const counts = new Map();
      for (const s of catalog)
        counts.set(s.movieTitle, (counts.get(s.movieTitle) || 0) + 1);
      const popular = [...movies].sort((a, b) => counts.get(b) - counts.get(a));
      const pick = [
        old,
        stored("movie", ""),
        popular.find((m) => counts.get(m) <= 60 && counts.get(m) >= 8),
        popular[0],
      ].find((m) => movies.includes(m));
      if (pick) $("movie").value = pick;
      choices();
      if (pick && pick === old) {
        for (const id of ["brands", "formats"])
          for (const b of all("#" + id + " button"))
            b.classList.toggle("active", previous[id].includes(b.textContent));
        for (const t of all("#theaters input"))
          t.checked = previous.theaters.includes(t.value);
        $("includeBackups").checked = previous.includeBackups;
        labels();
        updatePriority();
      }
      if (!movies.length)
        throw Error(
          "No showtimes found. Try a wider radius or different dates.",
        );
    } catch (e) {
      if (k === key()) {
        listingKey = "";
        $("movie").innerHTML = option("Retry listings", "retry");
        $("progress").textContent = e.message;
        throw e;
      }
    } finally {
      if (loading?.key === k) {
        loading = null;
        $("go").disabled = false;
      }
    }
  })();
  loading = { key: k, task };
  return task;
}
for (const id of ["zip", "radius", "start", "end"])
  $(id).onchange = () => {
    if (id === "radius") save("radius", $("radius").value);
    if ($("end").value < $("start").value) $("end").value = $("start").value;
    if ($("zip").checkValidity() && $("start").value && $("end").value)
      listings().catch(() => {});
  };
$("locate").onclick = () =>
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        $("zip").value = (
          await (
            await api(
              "zip?lat=" + pos.coords.latitude + "&lon=" + pos.coords.longitude,
            )
          ).json()
        ).zip;
        await listings();
      } catch (e) {
        alert(e.message);
      }
    },
    () => alert("Location unavailable. Enter a ZIP code instead."),
  );
function setZone(z) {
  zone = z;
  all("#zones button").forEach((b) =>
    b.classList.toggle("active", b.dataset.zone === z),
  );
  $("draw").textContent = z === "custom" ? "Edit custom zones" : "Draw zones";
}
$("zones").onclick = (e) => {
  if (e.target.dataset.zone) setZone(e.target.dataset.zone);
};
$("minus").onclick = () =>
  ($("party").value = Math.max(1, +$("party").value - 1));
$("plus").onclick = () =>
  ($("party").value = Math.min(12, +$("party").value + 1));
$("crowd").oninput = () => ($("crowdValue").value = $("crowd").value + "%");
function preferences() {
  return {
    zone,
    cells: [...cells],
    recline: $("recline").value,
    weights: weights.map((_, i) => +$("w" + i).value),
    ...Object.fromEntries(
      ["radius", "party", "skip", "crowd", "minRoom", "minSeat"].map((k) => [
        k,
        +$(k).value,
      ]),
    ),
    ...Object.fromEntries(Object.keys(checks).map((k) => [k, $(k).checked])),
  };
}
function matches() {
  const brands = selected("brands"),
    formats = prefs.formats,
    theaters = all("#theaters :checked").map((t) => t.value);
  const fits = (items, x) => !items.length || items.includes(x);
  return catalog
    .filter(
      (s) =>
        s.movieTitle === $("movie").value &&
        fits(brands, brand(s)) &&
        (prefs.includeBackups || matchesFormats(s, formats)) &&
        fits(theaters, s.name) &&
        (!$("strictTime").checked ||
          inWindow(s.time, $("earliest").value, $("latest").value)) &&
        (!prefs.heated || /heated/i.test(s.amenities)) &&
        (prefs.recline !== "require" || roomScore(s).recliner),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.time.localeCompare(b.time) ||
        a.miles - b.miles,
    );
}
function banner() {
  const s = activeShow;
  $("movieInfo").innerHTML =
    '<div class="hero">' +
    (s?.poster ? '<img alt="" src="' + esc(s.poster) + '">' : "") +
    '<div><div class="eyebrow">' +
    esc(place) +
    " &nbsp; / &nbsp; " +
    prefs.radius +
    " miles</div><h1>" +
    esc(title(s?.movieTitle || "Choose a movie")) +
    '</h1><div class="meta">' +
    icon("calendar-days", 15) +
    day($("start").value) +
    ($("end").value !== $("start").value ? " – " + day($("end").value) : "") +
    " &nbsp; · &nbsp; " +
    icon("armchair", 16) +
    prefs.party +
    " seat" +
    (prefs.party > 1 ? "s together" : "") +
    " &nbsp; · &nbsp; " +
    esc(s?.runtime) +
    "</div></div></div>";
}
async function search(refresh = false, initial = false, keepPanel = false) {
  clearTimeout(formatTimer);
  const seq = ++sequence;
  busy = false;
  request?.abort();
  $("progress").textContent = "Finding nearby showtimes…";
  try {
    if (initial) {
      $("results").innerHTML =
        '<div class="grid skeleton"><div></div><div></div><div></div></div>';
    }
    await listings(initial);
    if (seq !== sequence || key() !== listingKey) return;
    if ($("latest").value && $("earliest").value > $("latest").value)
      throw Error("The start time must be before the end time.");
    prefs = preferences();
    prefs.formats = selected("formats");
    prefs.includeBackups = $("includeBackups").checked;
    candidates = matches();
    updatePriority();
    activeShow = catalog.find((s) => s.movieTitle === $("movie").value);
    save("zip", $("zip").value);
    save("radius", $("radius").value);
    save("movie", $("movie").value);
    if (!keepPanel) document.body.classList.remove("opened");
    onlySaved = false;
    page = 1;
    hidden.clear();
    compare.clear();
    message = "";
    if (view === "Compare") view = "Grid";
    const old = maps;
    maps = new Map();
    if (refresh)
      candidates.sort((a, b) => Number(old.has(b.id)) - Number(old.has(a.id)));
    if (!refresh)
      for (const s of candidates) {
        const m = old.get(s.id);
        if (m?.checked > Date.now() / 1000 - 45) maps.set(s.id, m);
      }
    banner();
    await load(refresh, initial ? 18 : Math.min(60, Math.max(36, old.size)));
  } catch (e) {
    $("progress").textContent = e.message;
    if (!activeShow)
      $("results").innerHTML =
        '<div class="empty"><h2>Couldn’t load listings</h2><p>Check your location and dates, then try again.</p><button id="retry">Retry</button></div>';
  }
}
async function load(refresh = false, count = 36) {
  const seq = sequence;
  request = new AbortController();
  busy = true;
  message = "";
  render();
  try {
    const ids = candidates
      .filter((s) => !maps.has(s.id))
      .sort(priorityOrder)
      .slice(0, count)
      .map((s) => s.id);
    if (!ids.length) return;
    const response = await api("maps", { ids, refresh }, request.signal);
    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done || seq !== sequence) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const m = JSON.parse(line);
        maps.set(m.id, m.layout ? prepare(m) : m);
      }
      if (!pending) {
        pending = true;
        setTimeout(() => {
          pending = false;
          render();
        }, 180);
      }
    }
  } catch (e) {
    if (e.name !== "AbortError") {
      message = e.message;
      listingKey = "";
    }
  } finally {
    if (seq === sequence) {
      busy = false;
      render();
    }
  }
}
$("filters").onsubmit = (e) => {
  e.preventDefault();
  search();
};
$("refresh").onclick = () => {
  listingKey = "";
  search(true);
};
$("reset").onclick = () => {
  clearTimeout(formatTimer);
  const zip = $("zip").value;
  HTMLFormElement.prototype.reset.call($("filters"));
  $("clearTheaters").click();
  if ($("formats").classList.contains("expanded")) $("moreFormats").click();
  all("#brands .active, #formats .active").forEach((button) =>
    button.classList.remove("active"),
  );
  labels();
  clearPriority();
  $("zip").value = zip;
  localStorage.removeItem("radius");
  $("start").value = $("end").value = today;
  $("party").value = 2;
  setZone("anywhere");
  syncSchedule();
  showSection("basic");
  markAdvanced();
  $("basic").scrollTop = 0;
  cells.fill(0);
  $("crowd").oninput();
  listingKey = "";
  listings().catch(() => {});
};
$("toggle").onclick = () => {
  document.body.classList.toggle(innerWidth <= 780 ? "opened" : "collapsed");
  render();
};
$("closePanel").onclick = () => document.body.classList.remove("opened");
const groupLabel = (g) =>
  g.length < 3 ? g.map((s) => s.id).join(" + ") : g[0].id + "–" + g.at(-1).id;
const link = (r) =>
  /^https:\/\/(tickets|www)\.fandango\.com\//.test(r.ticketUrl)
    ? '<a class="book" target="_blank" rel="noopener noreferrer" href="' +
      esc(r.ticketUrl) +
      '">Tickets ' +
      icon("arrow-up-right", 15) +
      "</a>"
    : "";
const byId = (id) => results.find((r) => r.id === id);
const observer = new IntersectionObserver(
  (entries) => {
    for (const e of entries)
      if (e.isIntersecting) {
        const r = byId(e.target.closest("[data-id]")?.dataset.id);
        if (r) draw(e.target, r, heat);
      }
  },
  { rootMargin: "250px" },
);
function badges(r) {
  const picked = (f) =>
    prefs.formats?.length && matchesFormats({ format: f }, prefs.formats);
  return (
    '<div class="formatBadges">' +
    [...(r.formats ?? [r.format])]
      .sort((a, b) => Number(picked(b)) - Number(picked(a)))
      .map(
        (f) =>
          '<span class="badge' +
          (picked(f) ? " picked" : "") +
          '">' +
          esc(f) +
          "</span>",
      )
      .join("") +
    "</div>"
  );
}
function card(r) {
  return `<article class="card" data-id="${esc(r.id)}">
 <div class="head">${priorityTag(r)}<div class="line"><h3 title="${esc(r.name)}">${esc(r.name)}</h3>${button("save", "Save this screening", "bookmark", favorites.has(r.id))}</div>
 <div class="meta">${day(r.date)} · <b>${r.displayTime}</b><span class="distance"> · ${r.miles} mi</span></div></div>
 <button class="map" data-action="open" aria-label="View seats at ${esc(r.name)}"><canvas></canvas><span class="zoom">${icon("maximize-2", 14)}</span></button>
 <div class="tail"><div class="line"><strong>${esc(groupLabel(r.group))}</strong><span class="match">${Math.round(r.score)}% match</span></div>
 ${badges(r)}<div class="meta">${roomScore(r).recliner ? "Recliners · " : ""}${Math.round(r.busy)}% unavailable</div>
 <div class="actions"><button class="link" data-action="open">Seat map</button>
 ${button("compare", "Compare", "columns-2", compare.has(r.id))}${button("pin", "Pin", "pin", pins.has(r.id))}${button("hide", "Hide", "eye-off")}${link(r)}</div></div></article>`;
}
function table(rows) {
  return (
    "<table><thead><tr>" +
    [
      "Theater",
      "Showtime",
      "Format",
      "Seats",
      "Seat",
      "Room",
      "Unavailable",
      "Match",
      "Tickets",
    ]
      .map((x) => "<th>" + x + "</th>")
      .join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (r) =>
          `<tr data-id="${esc(r.id)}"><td>${priorityTag(r)}${esc(r.name)} · ${r.miles} mi</td><td>${day(r.date)} · ${r.displayTime}</td><td>${badges(r)}</td><td><button class="link" data-action="open">${esc(groupLabel(r.group))}</button></td><td>${r.seat}</td><td>${r.room}</td><td>${Math.round(r.busy)}%</td><td>${Math.round(r.score)}%</td><td>${link(r)}</td></tr>`,
      )
      .join("") +
    "</tbody></table>"
  );
}
function emptySearchMessage() {
  if (
    prefs.zone === "custom" &&
    candidates.length &&
    [...maps.values()].some((m) => m.layout) &&
    prefs.cells.some((v) => v === 1 || v === 2)
  ) {
    return "No group fits entirely inside your painted zones with these filters. Try expanding the area or searching other dates.";
  }
  if (!prefs.formats?.length || prefs.includeBackups)
    return "Try a different movie, expand the radius or change your seat preferences.";
  const label = esc(prefs.formats.join(" or "));
  if (!candidates.length)
    return (
      "No " +
      label +
      " showtimes match these filters. Try other theaters or dates."
    );
  const checked = [...maps.values()].filter((m) => m.layout);
  if (!checked.length)
    return "No seat maps could be checked for " + label + ". Try refreshing.";
  const largest = checked.reduce(
    (best, m) => m.runs.reduce((n, run) => Math.max(n, run.length), best),
    0,
  );
  const reason =
    largest < prefs.party
      ? largest === 0
        ? "No open seats were listed."
        : "The largest available group was " +
          largest +
          (largest === 1 ? " seat." : " seats.")
      : "Try relaxing your seating requirements in Advanced or changing your seat zones.";
  return (
    "Checked " +
    checked.length +
    " " +
    label +
    " seat " +
    (checked.length === 1 ? "map" : "maps") +
    " for " +
    prefs.party +
    (prefs.party === 1 ? " seat. " : " seats together. ") +
    reason
  );
}
function render() {
  const sort = $("sort").value;
  const time = (r) => r.date + r.time;
  const order = (a, b) =>
    sort === "time"
      ? time(a).localeCompare(time(b))
      : ["busy", "miles"].includes(sort)
        ? a[sort] - b[sort]
        : b[sort] - a[sort];
  results = candidates
    .flatMap((s) => {
      const m = maps.get(s.id);
      if (!m?.layout) return [];
      if (m.preferences !== prefs) {
        m.preferences = prefs;
        m.result = rank(s, m, prefs);
      }
      return m.result ? [m.result] : [];
    })
    .sort(
      (a, b) =>
        Number(pins.has(b.id)) - Number(pins.has(a.id)) ||
        priorityOrder(a, b) ||
        order(a, b) ||
        b.score - a.score,
    );
  const visible = results.filter(
    (r) =>
      !hidden.has(r.id) &&
      (!onlySaved || favorites.has(r.id)) &&
      (view !== "Compare" || compare.has(r.id)),
  );
  const count = +$("limit").value || Math.max(1, visible.length);
  const last = Math.max(1, Math.ceil(visible.length / count));
  page = Math.min(last, page);
  const rows = visible.slice((page - 1) * count, page * count);
  const width = $("results").clientWidth;
  const columns = Math.min(
    +$("cols").value,
    Math.max(1, Math.floor((width + 16) / 174)),
  );
  $("colVal").value = columns;
  $("results").style.setProperty("--columns", columns);
  $("results").classList.toggle(
    "compact",
    view !== "List" && width / columns < 264,
  );
  $("saved").classList.toggle("active", onlySaved);
  $("explore").classList.toggle("active", !onlySaved);
  $("heat").classList.toggle("active", heat);
  $("density").hidden = ["List", "Table"].includes(view);
  all("#views button").forEach((b) =>
    b.classList.toggle("active", b.dataset.action === view),
  );
  $("savedCount").textContent = favorites.size;
  const failed = [...maps.values()].filter((m) => m.failed).length,
    missing = [...maps.values()].filter((m) => m.unavailable).length;
  const remaining = candidates.length - maps.size;
  $("progress").innerHTML =
    "<b>" +
    visible.length +
    (onlySaved ? " saved" : "") +
    " match" +
    (visible.length === 1 ? "" : "es") +
    "</b> &nbsp; · &nbsp; " +
    (busy ? "Checking " : "Checked ") +
    maps.size +
    " of " +
    candidates.length +
    " showtimes" +
    (prefs.formats?.length && !prefs.includeBackups
      ? " · " + esc(prefs.formats.join(" or "))
      : "") +
    (failed ? " · " + failed + " failed" : "") +
    (missing ? " · " + missing + " without maps" : "") +
    (heat ? " · Heatmap on" : "") +
    (compare.size ? " · " + compare.size + " selected" : "") +
    " " +
    esc(message);
  const grid = (items) =>
    '<div class="grid">' + items.map(card).join("") + "</div>";
  observer.disconnect();
  $("results").innerHTML = !rows.length
    ? `<div class="empty"><h2>${busy ? "Checking seat maps…" : view === "Compare" ? "Choose screenings to compare" : onlySaved ? "No saved matches in this search" : "No matches yet"}</h2><p>${busy ? "Results appear as soon as seats are found." : view === "Compare" ? "Use the split-view icon on a result in Grid view." : onlySaved ? "Bookmark a screening in Explore, or reopen its movie and dates." : remaining ? "Check more showtimes below or relax your filters." : emptySearchMessage()}</p></div>`
    : view === "Table"
      ? table(rows)
      : view === "List"
        ? '<div class="list">' + rows.map(card).join("") + "</div>"
        : view === "Calendar"
          ? unique(rows.map((r) => r.date))
              .sort(
                (a, b) =>
                  priorityOrder(
                    rows.find((r) => r.date === a),
                    rows.find((r) => r.date === b),
                  ) || a.localeCompare(b),
              )
              .map(
                (d) =>
                  '<h2 class="day">' +
                  day(d) +
                  "</h2>" +
                  grid(
                    rows
                      .filter((r) => r.date === d)
                      .sort(
                        (a, b) =>
                          priorityOrder(a, b) || time(a).localeCompare(time(b)),
                      ),
                  ),
              )
              .join("")
          : grid(rows);
  if (onlySaved) {
    const others = [...favorites].filter(
      (id) => !visible.some((r) => r.id === id),
    );
    if (others.length)
      $("results").insertAdjacentHTML(
        "beforeend",
        '<h2 class="day">Saved outside this view</h2>' +
          others
            .map((id) => {
              const b = bookmarks[id];
              return (
                '<div class="line archive"><div><b>' +
                esc(b.movie) +
                "</b><p>" +
                esc(b.name) +
                " · " +
                day(b.date) +
                " · " +
                esc(b.time) +
                "</p></div>" +
                link({ ticketUrl: b.url }) +
                '<button class="link" data-remove="' +
                esc(id) +
                '">Remove</button></div>'
              );
            })
            .join(""),
      );
  }
  all(".card canvas").forEach((c) => observer.observe(c));
  $("more").innerHTML =
    (last > 1
      ? `<button id="prev" ${page === 1 ? "disabled" : ""}>Previous</button>${page} / ${last}<button id="next" ${page === last ? "disabled" : ""}>Next</button>`
      : "") +
    (remaining && !busy
      ? '<button class="primary" id="load">Check ' +
        Math.min(36, remaining) +
        ' more showtimes</button><button id="loadAll">Check all remaining (' +
        remaining +
        ")</button>"
      : "") +
    (busy ? '<button id="stop">Stop</button>' : "") +
    (hidden.size ? '<button id="restore">Unhide all</button>' : "");
}
$("more").onclick = async (e) => {
  const id = e.target.id;
  if (id === "load") return load();
  if (id === "loadAll") {
    const seq = sequence;
    while (seq === sequence && maps.size < candidates.length) {
      await load();
      if (message || request.signal.aborted) return;
    }
    return;
  }
  if (id === "stop") return request.abort();
  if (id === "restore") hidden.clear();
  if (["prev", "next"].includes(id)) {
    page += id === "prev" ? -1 : 1;
    scrollTo(0, 0);
  }
  render();
};
function switchView(v) {
  view = v;
  page = 1;
  save("view", v);
  render();
}
$("views").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) switchView(b.dataset.action);
};
$("saved").onclick = () => {
  onlySaved = true;
  switchView("Grid");
};
$("explore").onclick = () => {
  onlySaved = false;
  switchView("Grid");
};
$("heat").onclick = () => {
  heat = !heat;
  render();
};
$("cols").oninput = () => {
  save("cols", +$("cols").value);
  render();
};
$("limit").onchange = $("sort").onchange = () => {
  page = 1;
  render();
};
let timer;
window.onresize = () => {
  clearTimeout(timer);
  timer = setTimeout(render, 130);
};
$("results").onclick = (e) => {
  if (e.target.id === "retry") return search();
  const remove = e.target.dataset.remove;
  if (remove) {
    favorites.delete(remove);
    delete bookmarks[remove];
    save("bookmarks", bookmarks);
    render();
    return;
  }
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const id = b.closest("[data-id]").dataset.id,
    action = b.dataset.action;
  if (action === "open") return inspect(byId(id));
  const set = { save: favorites, compare, pin: pins, hide: hidden }[action];
  if (set.has(id)) set.delete(id);
  else set.add(id);
  if (action === "save") {
    if (favorites.has(id)) {
      const r = byId(id);
      bookmarks[id] = {
        name: r.name,
        movie: r.movieTitle,
        time: r.displayTime,
        date: r.date,
        url: r.ticketUrl,
      };
    } else delete bookmarks[id];
    save("bookmarks", bookmarks);
  }
  render();
};
function modal(heading, html) {
  $("heading").textContent = heading;
  $("content").innerHTML = html;
  $("modal").showModal();
}
$("dismiss").onclick = () => $("modal").close();
const explanation =
  "<p>Seat quality rewards positions near the center, about 62% back in the seating area. This estimates the view from the layout. Screen dimensions, sightlines and physical condition are unknown.</p><p>The room score starts at 50. Listed premium formats add 20, recliners 15, laser projection 10 and Atmos or Dolby Cinema sound 5. Missing amenities earn no bonus. This is an estimate based on the listing.</p><p>Match combines seat and room scores, available percentage, distance relative to your radius, and your zone and recliner preferences. Adjust their weights under Advanced preferences. An unavailable seat may be held or blocked.</p>";
$("about").onclick = () => modal("How we rank a showing", explanation);
function inspect(r) {
  modal(
    r.name,
    `<p>${day(r.date)} · ${r.displayTime} · ${esc(r.address)}</p>${badges(r)}
 <div class="map"><canvas id="big"></canvas></div>
 <div class="legend"><button class="link" id="wide">Expand</button><span style="--c:${seatColors.chosen}">Your group</span><span style="--c:${seatColors.available}">Available</span><span style="--c:${seatColors.unavailable}">Unavailable</span><span style="--c:${seatColors.accessible}">Accessible / companion</span><button class="link" id="colors">Toggle heatmap</button></div>
 <p id="peek">Point to a seat to see its score. Select an available seat to see its best group.</p>
 <div class="line"><select aria-label="Matching seat groups" id="group">${r.groups.map((g, i) => option(groupLabel(g.group) + " · " + Math.round(g.score) + "% match", i)).join("")}</select>${link(r)}</div>
 <div class="scoreline" id="breakdown"></div><p>${esc(r.amenities)} · ${Math.round(r.busy)}% unavailable · Checked ${new Date(r.map.checked * 1000).toLocaleTimeString()}</p>
 <details><summary>How we scored this showing</summary>${explanation}</details>`,
  );
  let hot = heat;
  const update = () => {
    const g = r.groups[+$("group").value];
    $("breakdown").innerHTML =
      "<b>Seat " +
      g.seat +
      "/100</b><b>Room " +
      r.room +
      "/100</b><b>Match " +
      Math.round(g.score) +
      "%</b>";
    draw($("big"), r, hot, true, g.group);
    $("colors").textContent = hot
      ? "Heatmap on · Red to green"
      : "Show seat quality";
  };
  $("wide").onclick = () => {
    $("wide").textContent = $("modal").classList.toggle("wide")
      ? "Shrink"
      : "Expand";
    update();
  };
  $("group").onchange = update;
  $("colors").onclick = () => {
    hot = !hot;
    update();
  };
  $("big").onpointermove = $("big").onclick = (e) => {
    const seat = $("big").locate?.(e.offsetX, e.offsetY);
    if (!seat) return;
    const index = r.groups.findIndex((g) => g.group.includes(seat));
    $("peek").textContent =
      seat.id +
      " · Seat score " +
      seat.quality +
      "/100 · " +
      (seat.status !== "A"
        ? "Unavailable"
        : index < 0
          ? "Outside matching groups"
          : "Available");
    if (e.type === "click" && index >= 0) {
      $("group").value = index;
      update();
    }
  };
  update();
  const ro = new ResizeObserver(() => {
    if ($("big")) update();
  });
  ro.observe($("big"));
  $("modal").onclose = () => {
    ro.disconnect();
    $("modal").classList.remove("wide");
  };
}
$("draw").onclick = () => {
  const draft = [...cells];
  modal(
    "Draw your seating zones",
    '<p>Every seat in your group must be inside Ideal or Acceptable. Blank areas are excluded. If you only paint Avoid, all other areas stay open.</p><div class="segments" id="brush"><button class="active">Ideal</button><button>Acceptable</button><button>Avoid</button><button>Erase</button></div><div class="screen">SCREEN</div><div id="canvasGrid">' +
      draft
        .map(
          (v, i) =>
            '<button aria-label="Row ' +
            (1 + Math.floor(i / 16)) +
            ", column " +
            ((i % 16) + 1) +
            '" data-index="' +
            i +
            '" data-v="' +
            v +
            '"></button>',
        )
        .join("") +
      '</div><div class="line"><button id="clear">Clear</button><button class="primary" id="apply">Use these zones</button></div>',
  );
  let brush = 1;
  all("#brush button").forEach(
    (b, i) =>
      (b.onclick = () => {
        brush = (i + 1) % 4;
        all("#brush button").forEach((t) =>
          t.classList.toggle("active", t === b),
        );
      }),
  );
  function mark(b) {
    if (b?.dataset.index != null) {
      draft[b.dataset.index] = brush;
      b.dataset.v = brush;
    }
  }
  $("canvasGrid").onpointerdown = (e) => mark(e.target);
  $("canvasGrid").onpointermove = (e) => {
    if (e.buttons) mark(document.elementFromPoint(e.clientX, e.clientY));
  };
  $("canvasGrid").onclick = (e) => {
    if (e.detail === 0) mark(e.target);
  };
  $("clear").onclick = () => {
    draft.fill(0);
    all("#canvasGrid button").forEach((b) => (b.dataset.v = 0));
  };
  $("apply").onclick = () => {
    cells = draft;
    setZone(cells.some(Boolean) ? "custom" : "anywhere");
    $("modal").close();
    if ($("filters").reportValidity()) search(false, false, true);
  };
};
$("quick").onclick = () => {
  const ai = $("quick").dataset.ready === "yes";
  modal(
    "Quick search",
    "<p>" +
      (ai
        ? "Send a request to OpenAI to fill in your filters. Review before searching."
        : "Local shortcut · Enter a movie from the current listings, group size, chain, format or seating preference. For flexible language, configure an OpenAI key on the server.") +
      '</p><textarea id="prompt" rows="4" maxlength="600" placeholder="Dune, 3 seats together, AMC, IMAX, center, prefer recliners"></textarea><p id="note"></p><button class="primary" id="fill">Fill in filters</button>',
  );
  $("fill").onclick = async () => {
    const text = $("prompt").value.trim();
    if (!text) return;
    $("fill").disabled = true;
    try {
      const find = (re) => text.match(re)?.[1];
      const data = ai
        ? await (await api("assistant", { text, today })).json()
        : {
            party: find(/(\d+)\s*(?:seats?|people|tickets?)/i),
            brand: find(/(AMC|Regal|Cinemark)/i),
            formats: text.match(
              /\b(Infinity Vision|IMAX with Laser|IMAX 70mm|IMAX|Dolby Cinema|Dolby Atmos|Dolby|ScreenX|RPX|4DX|Standard|XL|PRIME|XD|3D|70mm)\b/gi,
            ),
            zone: find(/(center|back|aisle|anywhere)/i)?.toLowerCase(),
            recline: /reclin/i.test(text) ? "prefer" : null,
            movie: unique(catalog.map((s) => s.movieTitle)).find((m) =>
              text.toLowerCase().includes(title(m).split(":")[0].toLowerCase()),
            ),
          };
      if (!Object.values(data).some(Boolean))
        throw Error("Try “2 seats, AMC, center” or use the search filters.");
      for (const k of [
        "zip",
        "radius",
        "start",
        "end",
        "earliest",
        "latest",
        "recline",
        "crowd",
      ])
        if (data[k] != null) {
          const old = $(k).value;
          $(k).value = data[k];
          if (!$(k).value || !$(k).checkValidity()) $(k).value = old;
        }
      if ($("end").value < $("start").value) $("end").value = $("start").value;
      syncSchedule();
      showSection("basic");
      markAdvanced();
      $("basic").scrollTop = 0;
      await listings();
      const missing = [];
      if (data.movie) {
        const match = catalog.find((s) =>
          s.movieTitle.toLowerCase().includes(String(data.movie).toLowerCase()),
        );
        if (match) {
          $("movie").value = match.movieTitle;
          choices();
        } else missing.push(data.movie);
      }
      for (const [value, id] of [
        [data.brand, "brands"],
        [data.formats ?? data.format, "formats"],
      ]) {
        if (!value) continue;
        const buttons = all("#" + id + " button");
        const chosen = new Set();
        for (const name of [value].flat()) {
          const query = String(name).toLowerCase();
          const match =
            buttons.find((b) => b.textContent.toLowerCase() === query) ??
            buttons.find((b) => b.textContent.toLowerCase().includes(query));
          if (match) chosen.add(match);
          else missing.push(name);
        }
        if (chosen.size)
          buttons.forEach((b) => b.classList.toggle("active", chosen.has(b)));
      }
      if (["center", "back", "aisle", "anywhere"].includes(data.zone))
        setZone(data.zone);
      if (
        Number.isInteger(+data.party) &&
        +data.party >= 1 &&
        +data.party <= 12
      )
        $("party").value = data.party;
      $("crowd").oninput();
      markAdvanced();
      labels();
      reprioritize();
      if (data.formats || data.format || data.earliest || data.latest)
        showSection("priorities");
      document.body.classList.remove("collapsed");
      if (innerWidth <= 780) document.body.classList.add("opened");
      $("modal").close();
      $("progress").textContent =
        (missing.length ? "Couldn’t match " + missing.join(", ") + ". " : "") +
        "Review your filters and choose Find seats.";
    } catch (e) {
      if ($("note")) $("note").textContent = e.message;
    } finally {
      if ($("fill")) $("fill").disabled = false;
    }
  };
};
initFilters();
search(false, true);
