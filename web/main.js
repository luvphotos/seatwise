import { sharedVenue, venueQuery } from "./venue-share.mjs";
import { startVisits, track } from "./visits.mjs";
import { createTheaters } from "./theaters.js";
import { createHome } from "./home.js";
import { initSettings, openUnder } from "./settings-box.js";
import { length } from "./units.mjs";
import { hasOpenCaptions, openEnd } from "./listings.mjs";
import { previewQuery, searchHash, sharedSearch } from "./share.mjs";
import { initPickers, syncPickers } from "./pickers.js";
import {
  experienceAllowed,
  attributes,
  categories,
  missing,
  partition,
  rules,
  summary,
} from "./experience.mjs?v=3";
import { pickExperience } from "./experience-picker.js";
import { matchesFormats } from "./formats.mjs";
import {
  initFilters,
  showSection,
  syncSchedule,
  markAdvanced,
} from "./filters.js?v=2";
import { inWindow, preferredLabels } from "./priorities.mjs";
import { centerCell, prepare, rank, roomScore } from "./ranking.mjs?v=5";
import { pickGroups, groupSummary } from "./group-picker.js";
import { createAgent } from "./agent-session.js";
import { openChat } from "./chat.js";
import { calm } from "./reveal.mjs";
import { sizeChat } from "./resize.js";

import {
  arrangements,
  groupLabel,
  placementName,
  flexible,
  flexibility,
  runsFor,
} from "./grouping.mjs";
import { draw, seatColors, bands, qualityBand } from "./maps.js?v=5";
import { drawKey, takenSymbol } from "./seat-icons.mjs";
import { viewModes, viewReason } from "./room-model.mjs";
import {
  defaultDepth,
  openAuditoriums,
  scoreSeats,
} from "./auditoriums.mjs?v=2";
import { loadMaps, openSeats } from "./live-map.mjs";
import { areaNames, areaLabel } from "./areas.mjs";
import { pickAreas } from "./area-picker.js";
import {
  stored,
  save,
  schedule,
  savedZone,
  movieSettings,
  strings,
} from "./settings.mjs";
const hosted = document.documentElement.dataset.hosted === "true";
const auditoriums = openAuditoriums();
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
initSettings();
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
const through = (start, end) =>
  end === start ? "" : end === openEnd ? " onward" : " – " + day(end);
const today = new Date().toLocaleDateString("sv-SE");
const venueLink = !location.hash ? sharedVenue(location.search) : null;
const settingsKey = "movieseats.search.v1";
let shared, shareError, appliedSearch;
try {
  shared = sharedSearch(location.hash, today);
} catch (error) {
  shareError = error.message;
}
const sharedTab = location.hash.startsWith("#search=");
window.addEventListener("hashchange", () => {
  if (sharedTab || location.hash.startsWith("#search=")) location.reload();
});
let savedSearch = shared ?? stored(settingsKey, {});
const display = stored("movieseats.display.v1", {});
const shareIcon = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M12 3v12m-5-7 5-5 5 5M5 12H3v9h18v-9h-2"/></svg>';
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
const phone = matchMedia("(max-width: 780px)");
const views = ["Grid", "List", "Table", "Calendar", "Compare"];
const checks = {
  hideOpenCaptions: "Hide open captions",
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
      (id === "hideOpenCaptions"
        ? 'role="switch" checked'
        : id === "access"
          ? "checked"
          : "") +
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
for (const b of all("#views button")) {
  const label = document.createElement("span");
  label.className = "mobile";
  label.textContent = b.dataset.action;
  b.append(label);
}
let catalog = [],
  zone = "anywhere",
  cells = Array(192).fill(0),
  view = shared ? "Grid" : stored("view", "Grid"),
  heat = display.heat === true,
  page = 1,
  onlySaved = false;
if (!views.includes(view) || view === "Compare") view = "Grid";
// `results` is what the board shows: the manual search's matches, or the
// Quick search's while `board` is set.
let results = [],
  matched = [],
  board = null,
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
  pending = null;
const bookmarks = stored("bookmarks", {}),
  favorites = new Set(Object.keys(bookmarks)),
  compare = new Set(),
  hidden = new Set(),
  pins = new Set();
$("savedCount").textContent = favorites.size;
$("cols").value = stored("cols", 3);
$("zip").value = savedSearch.zip ?? stored("zip", "10001");
if (!$("zip").validity.valid) $("zip").value = "10001";
$("radius").value = savedSearch.radius ?? stored("radius", "5");
if (!$("radius").value) $("radius").value = "5";
$("start").min = $("end").min = today;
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
let preferredFormats = strings(savedSearch.preferredFormats).filter((t) =>
    Object.values(categories).flat().includes(t),
  ),
  picks = [],
  excluded = strings(savedSearch.excluded).filter((t) =>
    Object.values(categories).some((tags) => tags.includes(t)),
  ),
  backup = { visible: false, pool: [] };
function venueFilter() {
  const chains = selected("brands"),
    locations = all("#theaters :checked").map((t) => t.value);
  return (s) =>
    (!chains.length || chains.includes(brand(s))) &&
    (!locations.length || locations.includes(s.name));
}
function movieRows() {
  const title = $("movie").value;
  return catalog.filter((s) => s.movieTitle === title);
}
function captionAllowed(show) {
  return !$("hideOpenCaptions").checked || !hasOpenCaptions(show);
}
function timeFits(s) {
  return (
    !$("strictTime").checked ||
    inWindow(s.time, $("earliest").value, $("latest").value)
  );
}
function scopedRows() {
  return movieRows()
    .filter(venueFilter())
    .filter(captionAllowed)
    .filter(timeFits);
}
function labels() {
  const chains = selected("brands");
  const allowed = new Set(
    movieRows()
      .filter((s) => !chains.length || chains.includes(brand(s)))
      .map((s) => s.name),
  );
  for (const input of all("#theaters input")) {
    const excluded = !allowed.has(input.value);
    input.parentElement.dataset.excluded = String(excluded);
    if (excluded) input.checked = false;
  }
  const t = all("#theaters :checked").length;
  $("pickTheater").textContent = t
    ? t + (t === 1 ? " location selected" : " locations selected")
    : "Choose locations";
  all("#brands button").forEach((b) =>
    b.setAttribute("aria-pressed", b.classList.contains("active")),
  );
  const venues = movieRows().filter(venueFilter());
  // A strict time window may have no matches. Keep the requested experience
  // so we can still look for it just outside that window.
  if (venues.length)
    picks = picks.filter((t) => venues.some((s) => attributes(s).has(t)));
  const rows = venues.filter(captionAllowed).filter(timeFits);
  const groups = rules(picks);
  const count = rows.filter(
    (s) => experienceAllowed(s, excluded) && !missing(s, groups).length,
  ).length;
  $("experienceSummary").textContent =
    summary(picks, excluded) || "All experiences";
  $("experienceCount").textContent =
    count + " matching showtime" + (count === 1 ? "" : "s");
}
$("brands").onclick = (e) => {
  if (e.target.tagName !== "BUTTON") return;
  e.target.classList.toggle("active");
  updatePriority();
};
$("experience").onclick = () => {
  pickExperience(scopedRows(), { picks, excluded }, modal, icon, (draft) => {
    ({ picks, excluded } = draft);
    applyFormats();
  });
};
$("strictTime").onchange = reprioritize;
$("hideOpenCaptions").onchange = applyFormats;
let formatTimer;
function applyFormats() {
  clearTimeout(formatTimer);
  reprioritize();
  rememberFilters();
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
  if (show.agent)
    return show.featured
      ? '<div class="priorityTag">' +
          icon("sparkles", 13) +
          "<span>Claude’s pick</span></div>"
      : "";
  if (show.reasons?.length)
    return '<div class="tradeoff">' + esc(show.reasons.join(" · ")) + "</div>";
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
  syncPickers();
  const options = {
    date: $("preferredDate").value,
    start: $("earliest").value,
    end: $("latest").value,
    formats: [],
  };
  const hasTime = Boolean(options.start || options.end);
  const invalid = options.end && options.start > options.end;
  $("latest").setCustomValidity(
    invalid ? "Choose an end time after the start time." : "",
  );
  preferredFormats = preferredFormats.filter((t) => !excluded.includes(t));
  $("clearPreferredFormats").hidden = !preferredFormats.length;
  $("clearPreferredFormats").textContent =
    "Prefer " + preferredFormats.join(" or ") + " ×";
  const total =
    Number(Boolean(options.date)) +
    Number(hasTime) +
    Number(!!preferredFormats.length);
  $("strictTime").parentElement.hidden = !hasTime;
  if (!hasTime) $("strictTime").checked = false;
  labels();
  document
    .querySelector('[aria-controls="priorities"]')
    .classList.toggle(
      "hasChoices",
      Boolean(total || picks.length || excluded.length) ||
        $("start").value !== today ||
        $("end").value !== today,
    );
  $("clearPriority").hidden = !total && !picks.length && !excluded.length;
  preferenceHits.clear();
  for (const show of candidates) {
    const tags = preferredLabels(show, options);
    const hit = preferredFormats.find((t) => attributes(show).has(t));
    if (hit) tags.push(hit);
    preferenceHits.set(show.id, tags);
  }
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
          " current showtimes match your preferences before seat checks."
        : "No current showtimes match every preference.";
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
$("clearPreferredFormats").onclick = () => {
  preferredFormats = [];
  applyFormats();
};
function clearPriority() {
  preferredFormats = [];
  $("preferredDate").value = $("earliest").value = $("latest").value = "";
  $("strictTime").checked = false;
  picks = [];
  excluded = [];
  reprioritize();
}
$("clearPriority").onclick = () => {
  clearPriority();
  applyFormats();
};
updatePriority();
function choices() {
  syncPickers();
  const rows = catalog.filter((s) => s.movieTitle === $("movie").value);
  $("brands").innerHTML = chipButtons(unique(rows.map(brand)));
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
$("theaters").onchange = updatePriority;
$("movie").onchange = choices;
let areas = [];
const initialAreas = strings(savedSearch.areas ?? stored("nyAreas", [])).filter(
  (n) => areaNames.includes(n),
);
let lastAreas = initialAreas.length
  ? initialAreas
  : strings(savedSearch.lastAreas).filter((n) => areaNames.includes(n));
function locationMode(names) {
  areas = names;
  const byArea = areas.length > 0;
  if (byArea) lastAreas = areas;
  for (const [id, active] of [
    ["zipMode", !byArea],
    ["areaMode", byArea],
  ]) {
    $(id).classList.toggle("active", active);
    $(id).setAttribute("aria-pressed", active);
  }
  $("zipFields").hidden = $("zip").disabled = $("radius").disabled = byArea;
  $("editAreas").hidden = !byArea;
  $("editAreas").firstElementChild.textContent = areaLabel(areas);
  $("editAreas").title = areas.join(", ");
  $("editAreas").setAttribute(
    "aria-label",
    "Change areas, " + areas.join(", "),
  );
  $("w3").closest("label").hidden = $("w3").disabled = byArea;
  $("sort").querySelector('[value="miles"]').hidden = byArea;
  if (byArea && $("sort").value === "miles") $("sort").value = "score";
  syncPickers();
}
// The default ZIP keeps Explore usable, but it isn't the visitor's location
// until they choose one. Home hides theaters and showtimes until then.
const defaultZip = "10001";
let located =
  sharedTab || savedSearch.located === true || initialAreas.length > 0;
function notePlace(name) {
  if (typeof name !== "string" || areas.length) return;
  save("place.name", { zip: $("zip").value, name: name.replace(/, [A-Z]{2}\b.*$/, "") });
  showPlace();
}
function showPlace() {
  if (areas.length || $("zip").value !== defaultZip) located = true;
  const known = stored("place.name", {});
  const text = !located
    ? "Set location"
    : areas.length
      ? areaLabel(areas)
      : (known.zip === $("zip").value && typeof known.name === "string"
          ? known.name
          : $("zip").value) + " · " + $("radius").value + " mi";
  $("placeText").textContent = text;
  $("placeButton").setAttribute("aria-label", located ? "Location: " + text : text);
  $("placeButton").classList.toggle("set", located);
}
function changeLocation(names) {
  located = true;
  locationMode(names);
  rememberFilters();
  if (!$("zip").checkValidity()) {
    $("zip").focus();
    return;
  }
  search(false, false, true);
}
$("zipMode").onclick = () => {
  if (areas.length) changeLocation([]);
};
$("editAreas").onclick = $("areaMode").onclick = () =>
  pickAreas(lastAreas, modal, icon, changeLocation);
const listingQuery = ({ areas, zip, radius, start, end }) =>
  new URLSearchParams({
    ...(areas.length
      ? { areas: areas.join(","), ...(!hosted ? { local: "1" } : {}) }
      : { zip, radius }),
    start,
    end,
  }).toString();
const key = () =>
  listingQuery({
    areas,
    zip: $("zip").value,
    radius: $("radius").value,
    start: $("start").value,
    end: $("end").value,
  });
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
let cancelListing;
function loadDays(key) {
  cancelListing?.();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./search-worker.mjs", import.meta.url), {
      type: "module",
    });
    let before;
    const stop = () => {
      worker.terminate();
      cancelListing = null;
      if (before != null) $("progress").textContent = before;
    };
    cancelListing = () => {
      stop();
      reject(new DOMException("Search changed", "AbortError"));
    };
    worker.onmessage = ({ data }) => {
      if (data.progress) {
        const note = "Loading dates… " + Math.round(data.progress * 100) + "%";
        $("movie").innerHTML = option(note, "");
        syncPickers();
        before ??= $("progress").textContent;
        $("progress").textContent = note;
        return;
      }
      stop();
      if (data.error) reject(Error(data.error));
      else resolve(data);
    };
    worker.onerror = () => {
      stop();
      reject(Error("Could not load listings. Please retry."));
    };
    worker.postMessage(key);
  });
}
function populateMovies() {
  const onSale = new Set(catalog.map((s) => s.movieTitle));
  const movies = unique(
    [...catalog, ...(catalog.soon ?? [])].map((s) => s.movieTitle),
  ).sort();
  $("movie").innerHTML =
    movies
      .map((m) => option(title(m) + (onSale.has(m) ? "" : " (not on sale yet)"), m))
      .join("") ||
    option("No movies nearby", "");
  return movies;
}
let loading,
  listingTime = 0;
async function listings(initial = false) {
  const k = key();
  if (!loading && k === listingKey && Date.now() - listingTime < 300000) return;
  if (loading?.key === k) return loading.task;
  $("filterError").textContent = "";
  $("go").disabled = true;
  $("experience").disabled = true;
  $("movie").innerHTML = option("Loading movies…", "");
  syncPickers();
  const task = (async () => {
    try {
      if (!hosted && !areas.length) cancelListing?.();
      const data =
        hosted || areas.length
          ? await loadDays(k)
          : await (await api("shows?" + k)).json();
      if (k !== key()) return;
      catalog = Object.assign(data.shows, { soon: data.soon ?? [] });
      place = data.place;
      if (located) notePlace(place);
      listingKey = k;
      listingTime = Date.now();
      // Reset or a preference edit can happen while the listings are in flight.
      const previous = initial && shared ? shared : currentMovie();
      const movies = populateMovies();
      if (initial && shared && !movies.includes(shared.movie))
        throw Error(
          "The shared movie is no longer listed for these dates and locations.",
        );
      const counts = new Map();
      for (const s of catalog)
        counts.set(s.movieTitle, (counts.get(s.movieTitle) || 0) + 1);
      const popular = [...movies].sort((a, b) => counts.get(b) - counts.get(a));
      const pick = [
        previous.movie,
        popular.find((m) => counts.get(m) <= 60 && counts.get(m) >= 8),
        popular[0],
      ].find((m) => movies.includes(m));
      if (pick) $("movie").value = pick;
      choices();
      if (pick) {
        const restored = movieSettings(previous, pick);
        for (const b of all("#brands button"))
          b.classList.toggle("active", restored.brands.includes(b.textContent));
        for (const t of all("#theaters input"))
          t.checked = restored.theaters.includes(t.value);
        picks = restored.picks;
        updatePriority();
        if (initial && shared) {
          const restoredSearch = currentMovie();
          for (const key of [
            "brands",
            "theaters",
            "picks",
            "excluded",
            "preferredFormats",
          ]) {
            const actual =
              restoredSearch[key] ??
              (key === "excluded" ? excluded : preferredFormats);
            if (shared[key].some((value) => !actual.includes(value)))
              throw Error(
                "A theater or format in this shared search is no longer available. Try adjusting the filters.",
              );
          }
        }
        rememberFilters();
      }
      if (!movies.length)
        throw Error(
          areas.length
            ? "No showtimes found. Try other areas or dates."
            : "No showtimes found. Try a wider radius or different dates.",
        );
    } catch (e) {
      if (k === key()) {
        listingKey = "";
        $("movie").innerHTML = option("Retry listings", "retry");
        $("filterError").textContent = e.message;
        $("progress").textContent = e.message;
        throw e;
      }
    } finally {
      if (loading?.key === k) {
        loading = null;
        syncPickers();
        $("experience").disabled = false;
        $("go").disabled = false;
      }
    }
  })();
  loading = { key: k, task };
  return task;
}
for (const id of ["zip", "radius", "start", "end"])
  $(id).onchange = () => {
    if ($("end").value < $("start").value) $("end").value = $("start").value;
    if ($("zip").checkValidity() && $("start").value && $("end").value)
      listings().catch(() => {});
  };
// About a block is precise enough to find a ZIP code.
const findZip = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(Error("Location unavailable. Enter a ZIP code instead."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        api(
          "zip?lat=" + coords.latitude.toFixed(3) + "&lon=" + coords.longitude.toFixed(3),
        )
          .then((res) => res.json())
          .then(({ zip }) => resolve(zip), reject),
      () => reject(Error("Location unavailable. Enter a ZIP code instead.")),
      { timeout: 15000, maximumAge: 600000 },
    );
  });
$("locate").onclick = async () => {
  try {
    $("zip").value = await findZip();
    located = true;
    rememberFilters();
    await listings();
  } catch (e) {
    alert(e.message);
  }
};
// The location button in the header sets the same ZIP and radius as the filters.
let afterPlace;
function openPlace(then) {
  afterPlace = then;
  const dialog = $("placePicker");
  $("placeZip").value = located && !areas.length ? $("zip").value : "";
  $("placeRadius").innerHTML = $("radius").innerHTML;
  $("placeRadius").value = $("radius").value;
  $("placeError").textContent = "";
  syncPickers();
  openUnder($("placeButton"), dialog);
}
function usePlace(names) {
  $("placePicker").close();
  const then = afterPlace;
  if (onHome()) {
    located = true;
    locationMode(names);
    rememberFilters();
    if (then) then();
    else homepage.refresh();
  } else changeLocation(names);
}
$("placeButton").onclick = () => openPlace();
$("closePlace").onclick = () => $("placePicker").close();
$("placeForm").onsubmit = (e) => {
  e.preventDefault();
  $("zip").value = $("placeZip").value;
  $("radius").value = $("placeRadius").value;
  usePlace([]);
};
$("placeLocate").onclick = async () => {
  const button = $("placeLocate");
  button.disabled = true;
  $("placeError").textContent = "Finding you…";
  try {
    const zip = await findZip();
    if (!$("placePicker").open) return;
    $("zip").value = zip;
    $("radius").value = $("placeRadius").value;
    usePlace([]);
  } catch (e) {
    $("placeError").textContent = e.message;
  } finally {
    button.disabled = false;
  }
};
$("placeAreas").onclick = () => {
  $("placePicker").close();
  pickAreas(lastAreas, modal, icon, (names) => {
    $("modal").close();
    usePlace(names);
  });
};
const positions = {
  anywhere: ["Anywhere", "Consider seats throughout the theater."],
  center: [
    "Center",
    "Every seat in your group must be inside the highlighted center area. You can view alternatives if none fit.",
  ],
  nearby: [
    "Near center",
    "Widen the center area by one grid step in each direction. The front rows still stay out.",
  ],
  back: ["Back", "Favor the rear rows."],
  aisle: ["Aisle", "Favor groups with a seat next to an aisle."],
  custom: [
    "Custom",
    "Draw where your group can sit. Blank areas are excluded unless you only mark seats to avoid.",
  ],
};
function presetCell(key, i) {
  const x = i % 16,
    y = Math.floor(i / 16);
  if (key === "center" || key === "nearby")
    return centerCell(i, key === "nearby" ? 1 : 0);
  if (key === "back") return y >= 8;
  if (key === "aisle") return x === 0 || x === 15;
  return true;
}
function setZone(z) {
  zone = z;
  $("zoneName").textContent = z === "custom" ? "Custom zones" : positions[z][0];
  $("zoneMini").innerHTML = cells
    .map(
      (v, i) =>
        `<i data-v="${z === "custom" ? v : Number(presetCell(z, i))}"></i>`,
    )
    .join("");
}
setZone(zone);
let flex = flexibility(savedSearch.flex);
function partySize(n) {
  const party = Math.max(1, Math.min(12, n));
  $("party").value = party;
  flex.minBlock = Math.min(flex.minBlock, Math.max(1, Math.floor(party / 2)));
  const summary = groupSummary(flex, party);
  const count = Object.keys(arrangements).filter((k) => flex[k]).length;
  $("arrangement").textContent =
    (flexible(flex, party)
      ? flex.separate
        ? "Separate seats OK"
        : count + " extra layout" + (count === 1 ? "" : "s")
      : summary) + " ›";
  $("groupButton").title = summary;
  $("minus").disabled = party === 1;
  $("plus").disabled = party === 12;
}
$("minus").onclick = () => partySize(+$("party").value - 1);
$("plus").onclick = () => partySize(+$("party").value + 1);
$("party").onclick = $("groupButton").onclick = () =>
  pickGroups(+$("party").value, flex, modal, icon, (n, f) => {
    flex = f;
    partySize(n);
    rememberFilters();
    if ($("filters").reportValidity()) search(false, false, true);
  });
$("crowd").oninput = () => ($("crowdValue").value = $("crowd").value + "%");
function preferences() {
  return {
    zone,
    flex: { ...flex },
    cells: [...cells],
    recline: $("recline").value,
    byArea: !!areas.length,
    weights: weights.map((_, i) =>
      areas.length && i === 3 ? 0 : +$("w" + i).value,
    ),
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
  const strict = $("strictTime").checked;
  return partition(
    movieRows()
      .filter(captionAllowed)
      .filter((s) => !prefs.heated || /heated/i.test(s.amenities)),
    {
      venue: venueFilter(),
      picks: prefs.formats,
      excluded: prefs.excluded,
      from: strict ? $("earliest").value : "",
      to: strict ? $("latest").value : "",
    },
  );
}
function hero(s, { eyebrow, heading, start, end, seats }) {
  return (
    '<div class="hero">' +
    (s?.poster ? '<img alt="" src="' + esc(s.poster) + '">' : "") +
    '<div><div class="eyebrow">' +
    eyebrow +
    "</div><h1>" +
    esc(heading) +
    '</h1><div class="meta"><span>' +
    icon("calendar-days", 15) +
    day(start) +
    through(start, end) +
    "</span><span>" +
    icon("armchair", 16) +
    esc(seats) +
    "</span>" +
    (s?.runtime
      ? "<span>" + icon("clock-3", 15) + esc(s.runtime) + "</span>"
      : "") +
    "</div></div>"
  );
}
const seatCount = (party, split) =>
  party +
  " seat" +
  (party > 1 ? (split ? "s · flexible" : "s together") : "");
function banner() {
  const s = activeShow;
  $("movieInfo").innerHTML = hero(s, {
    eyebrow:
      esc(place) +
      (prefs.byArea
        ? ""
        : ' <span class="radiusLabel">· &nbsp;' + prefs.radius + " mi</span>"),
    heading: title(s?.movieTitle || "Choose a movie"),
    start: $("start").value,
    end: $("end").value,
    seats: seatCount(prefs.party, flexible(prefs.flex, prefs.party)),
  });
  $("movieInfo").firstElementChild.insertAdjacentHTML(
    "beforeend",
    '<button id="shareSearch" aria-label="Share search" title="Share search">' + shareIcon + '<span>Share</span></button>',
  );
  $("shareSearch").onclick = shareResults;
}
function shareResults() {
  const s = appliedSearch;
  if (!s?.movie) return;
  const url = new URL(location.pathname, location.origin);
  if (hosted) url.search = previewQuery(s);
  url.hash = searchHash(s, $("sort").value);
  const area = s.areas.length
    ? s.areas.join(", ")
    : s.zip + " · " + s.radius + " mi";
  modal(
    "Share search",
    `<div class="shareBox">
    <strong>${esc(title(s.movie))}</strong>
    <div class="meta">${esc(area)} · ${day(s.start)}${through(s.start, s.end)} · ${s.party} ${s.party === 1 ? "seat" : "seats"}</div>
    <p>Anyone with this link can see your search area and applied filters. Seats are checked again when they open it.</p>
    <input id="shareUrl" aria-label="Search link" readonly>
    <div class="line"><button class="primary" id="copySearch">Copy link</button>${navigator.share ? '<button id="sendSearch">Share via…</button>' : ""}</div>
    <small id="shareStatus" role="status"></small></div>`,
  );
  const input = $("shareUrl"),
    status = $("shareStatus"),
    copy = $("copySearch");
  input.value = url.href;
  input.onclick = () => input.select();
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      copy.textContent = "Link copied";
      status.textContent = "Ready to paste into a message.";
    } catch {
      input.focus();
      input.select();
      status.textContent =
        "Select Copy on your device to copy the highlighted link.";
    }
  };
  if ($("sendSearch"))
    $("sendSearch").onclick = async () => {
      try {
        await navigator.share({
          title: title(s.movie) + " · MovieSeats",
          url: url.href,
        });
      } catch (e) {
        if (e.name !== "AbortError")
          status.textContent = "Use Copy link to share this search.";
      }
    };
}
// Showtimes Fandango lists before tickets go on sale. They have no seat maps,
// so they are listed under the results instead of checked.
let notOnSale = [];
function comingSoon() {
  const rows = board || onlySaved || busy ? [] : notOnSale;
  $("soon").hidden = !rows.length;
  if (!rows.length) return $("soon").replaceChildren();
  const groups = new Map();
  for (const s of [...rows].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
    const days = groups.get(s.date) ?? groups.set(s.date, new Map()).get(s.date);
    (days.get(s.name) ?? days.set(s.name, []).get(s.name)).push(s);
  }
  $("soon").innerHTML =
    `<details${candidates.length ? "" : " open"}><summary>Not on sale yet · ${rows.length} showtime${rows.length === 1 ? "" : "s"}</summary>` +
    "<p>Fandango lists these times, but seats open up once tickets go on sale.</p>" +
    [...groups]
      .map(
        ([date, theaters]) =>
          `<h3>${day(date)}</h3><dl>` +
          [...theaters]
            .map(
              ([name, shows]) =>
                `<dt>${esc(name)}</dt><dd>${shows
                  .map((s) => esc(s.displayTime + (/^(2D|Standard)$/.test(s.format) ? "" : " " + s.format)))
                  .join(" · ")}</dd>`,
            )
            .join("") +
          "</dl>",
      )
      .join("") +
    "</details>";
}
let fromHome = false;
async function search(refresh = false, initial = false, keepPanel = false, savedOnly = false) {
  clearTimeout(formatTimer);
  const seq = ++sequence;
  busy = false;
  request?.abort();
  clearTimeout(pending);
  pending = null;
  backup.controller?.abort();
  $("alternatives").hidden = true;
  $("progress").textContent = "Finding nearby showtimes…";
  try {
    if (initial || key() !== listingKey) {
      activeShow = null;
      candidates = [];
      matched = [];
      compare.clear();
      $("compareNow").hidden = true;
      for (const canvas of all("#results canvas")) observer.unobserve(canvas);
      $("movieInfo").replaceChildren();
      $("more").replaceChildren();
      $("results").innerHTML =
        '<div class="grid skeleton"><div></div><div></div><div></div></div>';
    }
    await listings(initial);
    if (seq !== sequence || key() !== listingKey) return;
    if ($("latest").value && $("earliest").value > $("latest").value)
      throw Error("The start time must be before the end time.");
    labels();
    prefs = preferences();
    prefs.formats = [...picks];
    prefs.excluded = [...excluded];
    const pool = matches();
    candidates = pool.exact;
    backup = {
      pool: pool.alternatives,
      maps: new Map(),
      visible: false,
      original: null,
    };

    backup.looser = { ...prefs, crowd: Math.min(100, prefs.crowd + 15) };
    updatePriority();
    const chosen = (s) => s.movieTitle === $("movie").value;
    activeShow = catalog.find(chosen) ?? catalog.soon?.find(chosen);
    notOnSale = (catalog.soon ?? []).filter(chosen);
    rememberFilters();
    appliedSearch = structuredClone(savedSearch);
    if (!keepPanel && !initial && $("phoneFilters").open) {
      $("phoneFilters").close();
      scrollTo(0, 0);
    }
    onlySaved = savedOnly;
    // Opening Explore picks a movie by itself, so that isn't counted.
    if (!initial || fromHome) {
      track("movie", title($("movie").value));
      for (const f of picks) track("format", f);
      for (const input of all("#theaters input:checked")) track("theater", input.value);
    }
    fromHome = false;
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
    await load(
      refresh,
      initial ? (shared ? 36 : 18) : Math.min(60, Math.max(36, old.size)),
    );
  } catch (e) {
    if (seq !== sequence) return;
    if (board) return;
    $("progress").textContent = e.message;
    if (!activeShow) {
      const empty = e.message.startsWith("No showtimes found");
      $("results").innerHTML =
        '<div class="empty"><h2>' +
        (empty ? "No showtimes found" : "Couldn’t load listings") +
        "</h2><p>" +
        esc(empty ? e.message.replace("No showtimes found. ", "") : e.message) +
        '</p><button id="retry">Retry</button></div>';
    }
  }
}
async function fetchMaps(ids, refresh, signal, target, seq) {
  const batch = new Map(
    (target === maps ? candidates : backup.pool).map((show) => [show.id, show]),
  );
  function receive(m) {
    if (seq !== sequence || signal.aborted || !batch.has(m.id)) return;
    if (m.layout) {
      prepare(m);
      auditoriums.apply(batch.get(m.id), m);
    }
    target.set(m.id, m);
    if (target === maps && !pending) {
      pending = setTimeout(
        () => {
          pending = null;
          if (target === maps && seq === sequence) render(true);
        },
        target.size === 1 ? 16 : 150,
      );
    }
  }
  if (hosted) {
    await auditoriums.ready;
    return loadMaps(ids, refresh, signal, receive);
  }
  const [response] = await Promise.all([
    api("maps", { ids, refresh }, signal),
    auditoriums.ready,
  ]);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done || seq !== sequence) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) receive(JSON.parse(line));
  }
}
// Keep the exact search separate, including its cached seat maps and hard seat rules.
function nextBest(show, map) {
  if (!map?.layout) return;
  const result = rank(show, map, backup.looser);
  if (!result) return;
  const reasons = [...(show.reasons || [])];
  if (result.outsideCenter) reasons.unshift("Outside the center area");
  if (map.busy > backup.originalPrefs.crowd)
    reasons.push(Math.ceil(map.busy) + "% unavailable");
  return reasons.length ? { ...result, reasons } : undefined;
}
function weakResults() {
  return !matched.some((r) => r.seat >= 80);
}
async function prepareAlternatives() {
  const state = backup;
  if (!weakResults() || state.visible) return;
  // A later batch may have found center seats while other maps were loading.
  state.controller?.abort();
  state.loading = false;
  state.originalPrefs = prefs;
  const allowOffCenter = prefs.zone === "center" && !matched.length;
  const floor = allowOffCenter
    ? 0
    : Math.max(70, ...matched.map((r) => r.seat + 1));
  state.looser = {
    ...state.looser,
    allowOffCenter,
    minSeat: Math.max(floor, prefs.minSeat),
  };
  // Reuse the maps already checked for this movie and showing. Keep the
  // separately fetched time, theater and format alternatives across batches.
  const poolIds = new Set(state.pool.map((s) => s.id));
  for (const id of state.maps.keys())
    if (!poolIds.has(id)) state.maps.delete(id);
  const extras = [];
  for (const show of candidates) {
    const map = maps.get(show.id);
    if (
      map?.layout &&
      (allowOffCenter || map.busy > prefs.crowd) &&
      map.busy <= state.looser.crowd
    ) {
      extras.push(show);
      state.maps.set(show.id, map);
    }
  }
  state.list = [...extras, ...state.pool];
  if (!state.list.length) return;
  state.retry = false;
  const ids = state.pool
    .filter((s) => !state.maps.has(s.id))
    .slice(0, 18)
    .map((s) => s.id);
  state.loading = true;
  const controller = new AbortController();
  state.controller = controller;
  const seq = sequence;
  try {
    if (ids.length && state.maps.size - extras.length < 18)
      await fetchMaps(ids, false, controller.signal, state.maps, seq);
  } catch (e) {
    if (e.name !== "AbortError") state.retry = true;
  } finally {
    if (controller === state.controller) state.loading = false;
    if (seq === sequence && !controller.signal.aborted && !state.visible) {
      state.count = state.list.filter((s) =>
        nextBest(s, state.maps.get(s.id)),
      ).length;
      showAlternativeButton();
    }
  }
}
function showAlternativeButton() {
  const el = $("alternatives");
  el.hidden = true;
  if (
    board ||
    onlySaved ||
    view === "Compare" ||
    (!backup.visible &&
      (busy || !weakResults() || !backup.list?.length || backup.loading))
  )
    return;
  const available = backup.count || 0;
  if (!backup.visible && !available && backup.list.length <= backup.maps.size)
    return;
  el.hidden = false;
  const label = backup.visible
    ? "Back to exact matches"
    : available
      ? "Show next best available"
      : backup.retry
        ? "Retry next best available"
        : "Check next best available";
  const note = backup.visible
    ? backup.looser.allowOffCenter
      ? "Next best available · Seats outside the center are marked below."
      : "Next best available · Your group size and seating requirements are preserved."
    : available
      ? available +
        " alternative" +
        (available === 1 ? "" : "s") +
        (backup.looser.allowOffCenter
          ? " available for " +
            prefs.party +
            (prefs.party === 1
              ? " seat."
              : flexible(prefs.flex, prefs.party)
                ? " seats."
                : " seats together.")
          : matched.length
            ? " with better seats."
            : " with good seats.")
      : "Check other showings for better seats without changing your filters.";
  el.innerHTML =
    "<span>" + note + '</span><button type="button">' + label + "</button>";
}
$("alternatives").onclick = (e) => {
  if (!e.target.closest("button")) return;
  if (backup.visible) {
    sequence++;
    clearTimeout(pending);
    pending = null;
    request?.abort();
    busy = false;
    ({ candidates, maps, prefs } = backup.original);
    backup.visible = false;
    backup.count = backup.list.filter((s) =>
      nextBest(s, backup.maps.get(s.id)),
    ).length;
  } else {
    backup.original = { candidates, maps, prefs };
    backup.visible = true;
    candidates = backup.list;
    maps = backup.maps;
    prefs = backup.looser;
  }
  hidden.clear();
  compare.clear();
  message = "";
  updatePriority();
  render();
  if (backup.visible && !matched.length && maps.size < candidates.length)
    load();
};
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
    await fetchMaps(ids, refresh, request.signal, maps, seq);
  } catch (e) {
    if (e.name !== "AbortError") {
      message = e.message;
      listingKey = "";
    }
  } finally {
    if (seq === sequence) {
      clearTimeout(pending);
      pending = null;
      busy = false;
      render();
      if (!request.signal.aborted && !message && !backup.visible)
        prepareAlternatives();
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
  const { movie } = currentMovie();
  HTMLFormElement.prototype.reset.call($("filters"));
  for (const t of all("#theaters input")) t.checked = false;
  all("#brands .active").forEach((b) => b.classList.remove("active"));
  labels();
  clearPriority();
  $("zip").value = /^\d{5}$/.test(zip) ? zip : "10001";
  lastAreas = [];
  locationMode([]);
  $("start").value = $("end").value = today;
  flex = flexibility();
  partySize(2);
  setZone("anywhere");
  syncSchedule();
  showSection("basic");
  markAdvanced();
  syncPickers();
  $("basic").scrollTop = 0;
  cells.fill(0);
  $("crowd").oninput();
  listingKey = "";
  $("movie").value = movie;
  savedSearch = { movie };
  rememberFilters();
  search(false, false, true);
};
// Both layouts share the same form, custom pickers and display settings.
function arrangeControls() {
  $("displaySheet").close();
  $("phoneFilters").close();
  if (phone.matches) {
    $("phoneFilters").append($("panel"));
    $("displaySlot").append($("displayControls"));
    $("toggle").setAttribute("aria-haspopup", "dialog");
  } else {
    document.querySelector(".shell").prepend($("panel"));
    $("toggle").after($("displayControls"));
    $("toggle").removeAttribute("aria-haspopup");
  }
}
function openFilters() {
  $("phoneFilters").showModal();
  $("closePanel").focus({ preventScroll: true });
}
$("toggle").onclick = () => {
  if (phone.matches) return openFilters();
  document.body.classList.toggle("collapsed");
  rememberDisplay();
  render();
};
$("closePanel").onclick = () =>
  aiOpen() ? showChatResults() : $("phoneFilters").close();
$("viewOptions").onclick = () => $("displaySheet").showModal();
$("displayDone").onclick = $("closeDisplay").onclick = () =>
  $("displaySheet").close();
$("displaySheet").onclick = (e) => {
  if (
    e.target === $("displaySheet") &&
    e.clientY < $("displaySheet").getBoundingClientRect().top
  )
    $("displaySheet").close();
};
$("phoneColumns").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  save("phoneCols", Number(b.value));
  render();
};
phone.addEventListener("change", () => {
  arrangeControls();
  render();
});
const link = (r) =>
  /^https:\/\/(tickets|www)\.fandango\.com\//.test(r.ticketUrl)
    ? '<a class="book" data-film="' + esc(r.movieTitle) + '" target="_blank" rel="noopener noreferrer" href="' +
      esc(r.ticketUrl) +
      '">Tickets ' +
      icon("arrow-up-right", 15) +
      "</a>"
    : "";
const byId = (id) => results.find((r) => r.id === id);
// ResizeObserver paints before the frame is presented. Offscreen cards use
// content-visibility, so their canvases can wait until layout is available.
const previews = new WeakMap();
const observer = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const preview = previews.get(target);
    if (preview && target.isConnected)
      draw(target, preview.result, preview.heat);
  }
});

let arrivals = 0;
function renderCards(rows, streaming) {
  if (!streaming) arrivals = 0;
  const root = $("results");
  const groups = new Map();
  for (const row of rows) {
    const key = view === "Calendar" ? row.date : "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const existing = new Map(
    [...root.querySelectorAll(".card")].map((node) => [node.dataset.id, node]),
  );
  const containers = new Map(
    [...root.querySelectorAll("[data-section]")].map((node) => [
      node.dataset.section,
      node,
    ]),
  );
  // Reconcile in place so unchanged cards keep their focus and painted pixels.
  let cursor = root.firstElementChild;
  function place(node) {
    if (node !== cursor) root.insertBefore(node, cursor);
    cursor = node.nextElementSibling;
  }
  for (const [date, items] of groups) {
    const section = containers.get(date) || document.createElement("div");
    section.dataset.section = date;
    section.className = view === "List" ? "list" : "grid";
    if (date) {
      const heading = section.previousElementSibling?.matches("h2.day")
        ? section.previousElementSibling
        : document.createElement("h2");
      heading.className = "day";
      if (!heading.textContent) heading.textContent = day(date);
      place(heading);
      items.sort(
        (a, b) =>
          (board ? 0 : priorityOrder(a, b)) || a.time.localeCompare(b.time),
      );
    }
    place(section);
    let next = section.firstElementChild;
    for (const result of items) {
      const id = String(result.id);
      let node = existing.get(id);
      const isNew = !node;
      existing.delete(id);
      let canvas = node?.querySelector("canvas");
      const previous = previews.get(canvas);
      const html =
        streaming && previous?.result === result ? previous.html : card(result);
      if (!node || previous?.html !== html) {
        if (canvas) observer.unobserve(canvas);
        const template = document.createElement("template");
        template.innerHTML = html;
        const replacement = template.content.firstElementChild;
        if (node === next) next = node.nextElementSibling;
        node?.remove();
        node = replacement;
        canvas = node.querySelector("canvas");
        // A result that just arrived fades in, staggered within each batch.
        if (isNew && streaming) {
          node.classList.add("arrive");
          node.style.setProperty("--i", Math.min(arrivals++, 8));
        }
      }
      if (node !== next) section.insertBefore(node, next);
      next = node.nextElementSibling;
      if (
        previous?.result !== result ||
        previous.heat !== heat ||
        previous.html !== html
      ) {
        previews.set(canvas, { result, heat, html });
        observer.unobserve(canvas);
        observer.observe(canvas);
      }
    }
  }
  for (const node of existing.values()) {
    observer.unobserve(node.querySelector("canvas"));
    node.remove();
  }
  while (cursor) {
    const next = cursor.nextElementSibling;
    cursor.remove();
    cursor = next;
  }
}
function badges(r) {
  const picked = (f) =>
    !r.agent &&
    prefs.formats?.length && matchesFormats({ format: f }, prefs.formats);
  return (
    '<div class="formatBadges">' +
    [
      ...new Set([
        ...(r.formats ?? [r.format]),
        ...(hasOpenCaptions(r) ? ["Open captions"] : []),
      ]),
    ]
      .sort((a, b) => Number(picked(b)) - Number(picked(a)))
      .map(
        (f) =>
          '<span class="badge' +
          (picked(f) ? " picked" : "") +
          '" data-format="' + esc(f) + '">' +
          esc(f) +
          "</span>",
      )
      .join("") +
    "</div>"
  );
}
// Quick search can find several movies at once.
const film = (r) =>
  board?.mixed ? `<div class="film">${esc(title(r.movieTitle))}</div>` : "";
function card(r) {
  return `<article class="card" data-id="${esc(r.id)}">
 <div class="head">${priorityTag(r)}<div class="line"><h3 title="${esc(r.name)}">${esc(r.name)}</h3><button type="button" class="icon" data-action="share" title="Share showtime" aria-label="Share showtime at ${esc(r.name)} · ${esc(r.displayTime)}">${shareIcon}</button>${button("save", "Save this screening", "bookmark", favorites.has(r.id))}</div>${film(r)}
 <div class="meta">${day(r.date)} · <b>${r.displayTime}</b><span class="distance"> · ${r.area ? esc(r.area) : r.miles + " mi"}</span></div></div>
 <button class="map" data-action="open" aria-label="View seats at ${esc(r.name)}"><canvas></canvas><span class="zoom">${icon("maximize-2", 14)}</span></button>
 <div class="tail"><div class="line"><strong>${esc(groupLabel(r))}</strong><span class="match" data-grade="${qualityBand(Math.round(r.score))?.name || ""}">${Math.round(r.score)}% match</span></div>
 ${r.loose ? `<div class="placement">Closest open seats</div>` : ""}${r.split || r.pairs ? `<div class="placement">${placementName(r)}${r.split && r.closeness ? " · " + r.closeness + "% closeness" : ""}</div>` : ""}${badges(r)}<div class="meta">${roomScore(r).recliner ? "Recliners · " : ""}${Math.round(r.busy)}% unavailable</div>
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
          `<tr data-id="${esc(r.id)}"><td>${priorityTag(r)}${film(r)}${esc(r.name)} · ${r.area ? esc(r.area) : r.miles + " mi"}</td><td>${day(r.date)} · ${r.displayTime}</td><td>${badges(r)}</td><td><button class="link" data-action="open">${esc(groupLabel(r))}</button>${r.split ? " · " + placementName(r) : ""}${r.loose ? " · Closest open seats" : ""}</td><td>${r.seat}</td><td>${r.room}</td><td>${Math.round(r.busy)}%</td><td data-grade="${qualityBand(Math.round(r.score))?.name || ""}">${Math.round(r.score)}%</td><td>${link(r)}</td></tr>`,
      )
      .join("") +
    "</tbody></table>"
  );
}
function emptySearchMessage() {
  if (backup.visible) return "Try other dates or return to your exact search.";
  if (!candidates.length && notOnSale.length)
    return "Its showtimes are listed below. You can look for seats once tickets go on sale.";
  if (
    prefs.zone === "custom" &&
    candidates.length &&
    [...maps.values()].some((m) => m.layout) &&
    prefs.cells.some((v) => v === 1 || v === 2)
  ) {
    return "No group fits entirely inside your painted zones with these filters. Try expanding the area or searching other dates.";
  }
  if (!candidates.length && prefs.excluded?.length)
    return "No showtimes match. Try removing an exclusion in Theater experience or changing your dates.";
  if (!prefs.formats?.length)
    return prefs.byArea
      ? "Try a different movie, add areas or change your seat preferences."
      : "Try a different movie, expand the radius or change your seat preferences.";
  const label = esc(summary(prefs.formats));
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
    (best, m) =>
      runsFor(m, prefs.party).reduce((n, run) => Math.max(n, run.length), best),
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
    (prefs.party === 1
      ? " seat. "
      : flexible(prefs.flex, prefs.party)
        ? " seats. "
        : " seats together. ") +
    reason
  );
}
let displayOrder = new Map();
// Slide cards to their new places and bring new ones in gently.
function settleCards(change) {
  if (calm.matches || document.hidden) return change();
  const cards = () => all("#results .card");
  const old = new Map(
    cards().map((node) => [node.dataset.id, node.getBoundingClientRect()]),
  );
  change();
  const timing = { duration: 340, easing: "cubic-bezier(.2,.7,.2,1)" };
  let added = 0;
  const spots = cards().map((node) => [node, node.getBoundingClientRect()]);
  for (const [node, to] of spots) {
    if (to.top > innerHeight || to.bottom < 0) continue;
    const from = old.get(node.dataset.id);
    if (!from)
      node.animate(
        [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
        { ...timing, delay: Math.min(added++, 8) * 45, fill: "backwards" },
      );
    else if (from.left !== to.left || from.top !== to.top)
      node.animate(
        [
          { transform: `translate(${from.left - to.left}px,${from.top - to.top}px)` },
          { transform: "none" },
        ],
        timing,
      );
  }
}
function render(streaming = false) {
  if (!activeShow && !board) return;
  const sort = $("sort").value;
  const time = (r) => r.date + r.time;
  const order = (a, b) =>
    sort === "time"
      ? time(a).localeCompare(time(b))
      : ["busy", "miles"].includes(sort)
        ? a[sort] - b[sort]
        : b[sort] - a[sort];
  matched = candidates
    .flatMap((s) => {
      const m = maps.get(s.id);
      if (!m?.layout) return [];
      if (backup.visible) {
        const result = nextBest(s, m);
        return result ? [result] : [];
      }
      if (m.preferences !== prefs) {
        m.preferences = prefs;
        m.result = rank(s, m, prefs);
      }
      return m.result ? [m.result] : [];
    })
    .sort(
      (a, b) =>
        Number(pins.has(b.id)) - Number(pins.has(a.id)) ||
        (backup.visible && sort === "score"
          ? a.centerDistance - b.centerDistance ||
            b.seat - a.seat ||
            a.reasons.length - b.reasons.length
          : priorityOrder(a, b)) ||
        (sort === "score" ? Number(!!a.split) - Number(!!b.split) : 0) ||
        order(a, b) ||
        b.score - a.score,
    );
  results = matched;
  if (board) {
    // The session already has Claude's picks first, then the best matches.
    results = board.state.results
      .slice()
      .sort(
        (a, b) =>
          Number(pins.has(b.id)) - Number(pins.has(a.id)) ||
          (sort === "score" ? 0 : order(a, b)),
      );
    board.mixed = new Set(results.map((r) => r.movieTitle)).size > 1;
  }
  const pool = board?.state.candidates ?? candidates,
    loaded = board?.state.maps ?? maps,
    loading = board ? board.running : busy;
  const visible = results.filter(
    (r) =>
      !hidden.has(r.id) &&
      (!onlySaved || favorites.has(r.id)) &&
      (view !== "Compare" || compare.has(r.id)),
  );
  // Avoid moving a screening under the pointer with each incoming batch.
  // A normal render (including completion) applies the selected sort.
  if (streaming && view !== "Calendar") {
    visible.sort(
      (a, b) =>
        (displayOrder.get(a.id) ?? displayOrder.size) -
        (displayOrder.get(b.id) ?? displayOrder.size),
    );
  }
  displayOrder = new Map(visible.map((row, index) => [row.id, index]));
  const count = +$("limit").value || Math.max(1, visible.length);
  const last = Math.max(1, Math.ceil(visible.length / count));
  page = Math.min(last, page);
  const rows = visible.slice((page - 1) * count, page * count);
  const width = $("results").clientWidth;
  const columns = phone.matches
    ? stored("phoneCols", 1) === 2
      ? 2
      : 1
    : Math.min(+$("cols").value, Math.max(1, Math.floor((width + 16) / 174)));
  $("phoneColumns").hidden = ["List", "Table"].includes(view);
  for (const b of all("#phoneColumns button")) {
    b.setAttribute("aria-pressed", Number(b.value) === columns);
    b.classList.toggle("active", Number(b.value) === columns);
  }
  $("heat").setAttribute("aria-pressed", heat);
  $("viewOptions").classList.toggle(
    "active",
    view !== "Grid" || heat || columns === 2,
  );
  $("compareNow").hidden = !compare.size && view !== "Compare";
  $("compareNow").textContent =
    view === "Compare" ? "Back to results" : "Compare (" + compare.size + ")";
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
  for (const b of all("#views button")) {
    const active = b.dataset.action === view;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", active);
  }
  $("savedCount").textContent = favorites.size;
  const failed = [...loaded.values()].filter((m) => m.failed).length,
    missing = [...loaded.values()].filter((m) => m.unavailable).length;
  const remaining = pool.length - loaded.size;
  const loose = visible.filter((r) => r.loose).length;
  $("progress").toggleAttribute("data-searching", !!loading);
  $("progress").innerHTML =
    "<b>" +
    (loose
      ? visible.length +
        (visible.length === 1 ? " showtime · " : " showtimes · ") +
        (visible.length - loose || "none") +
        " with the seats you asked for"
      : visible.length +
        (onlySaved ? " saved" : "") +
        " match" +
        (visible.length === 1 ? "" : "es")) +
    '</b> <span class="checked">' +
    (loading ? "Checking " : "Checked ") +
    loaded.size +
    " of " +
    pool.length +
    " showtimes</span>" +
    (!board &&
    ((prefs.formats?.length && !backup.visible) || prefs.excluded?.length)
      ? " · " +
        esc(summary(backup.visible ? [] : prefs.formats, prefs.excluded))
      : "") +
    (failed ? " · " + failed + " failed" : "") +
    (missing ? " · " + missing + " without maps" : "") +
    (heat ? " · Heatmap on" : "") +
    (compare.size && !phone.matches ? " · " + compare.size + " selected" : "") +
    " " +
    esc(board ? "" : message);
  showAlternativeButton();
  const empty = () => {
    let heading, detail;
    if (loading) {
      heading = "Checking seat maps…";
      detail = "Results appear as soon as seats are found.";
    } else if (view === "Compare") {
      heading = "Choose screenings to compare";
      detail = "Use the split-view icon on a result in Grid view.";
    } else if (onlySaved) {
      heading = "No saved matches in this search";
      detail =
        "Bookmark a screening in Explore, or reopen its movie and dates.";
    } else if (results.length) {
      heading = "All matches are hidden";
      detail = "Use Unhide all to bring them back.";
    } else if (board) {
      heading = "No seats fit this request yet";
      detail =
        "Tell Claude what can change" +
        (remaining ? ", or check more showtimes below." : ".");
    } else if (
      !backup.visible &&
      prefs.zone === "center" &&
      [...maps.values()].some((m) => m.layout)
    ) {
      heading = remaining
        ? "No center seats found yet"
        : "No matching center seats found";
      detail =
        "We couldn’t find " +
        (prefs.party === 1
          ? "a seat"
          : prefs.party +
            (flexible(prefs.flex, prefs.party)
              ? " seats within your limits"
              : " seats together")) +
        " in the center area with these filters." +
        (remaining ? " Check more showtimes below." : "");
    } else {
      heading = remaining
        ? "No matches yet"
        : !candidates.length && notOnSale.length
          ? "Tickets aren’t on sale yet"
        : backup.visible
          ? "No better seats found"
          : "No seats matched your filters";
      detail = remaining
        ? "Check more showtimes below or relax your filters."
        : emptySearchMessage();
    }
    return `<div class="empty"><h2>${heading}</h2><p>${detail}</p></div>`;
  };
  if (rows.length && view !== "Table") renderCards(rows, streaming);
  else {
    for (const canvas of all("#results canvas")) observer.unobserve(canvas);
    $("results").innerHTML = rows.length ? table(rows) : empty();
  }
  comingSoon();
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

  $("more").innerHTML =
    (last > 1
      ? `<button id="prev" ${page === 1 ? "disabled" : ""}>Previous</button>${page} / ${last}<button id="next" ${page === last ? "disabled" : ""}>Next</button>`
      : "") +
    (remaining && !loading
      ? '<button class="primary" id="load">Check ' +
        Math.min(36, remaining) +
        ' more showtimes</button><button id="loadAll">Check all remaining (' +
        remaining +
        ")</button>"
      : "") +
    (loading ? '<button id="stop">Stop</button>' : "") +
    (hidden.size ? '<button id="restore">Unhide all</button>' : "");
}
$("more").onclick = async (e) => {
  const id = e.target.id;
  if (board) {
    if (id === "load") return chat?.check();
    if (id === "loadAll") return chat?.check(true);
    if (id === "stop") return board.stop?.();
  }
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
$("compareNow").onclick = () => {
  switchView(view === "Compare" ? "Grid" : "Compare");
  scrollTo(0, 0);
};
$("views").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) switchView(b.dataset.action);
};
$("saved").onclick = () => {
  if (onHome()) return enterSearch(true);
  if (!sharedTab) history.replaceState(null, "", "#saved");
  onlySaved = true;
  switchView("Grid");
};
$("explore").onclick = () => {
  if (onHome()) return enterSearch(false);
  if (!sharedTab) history.replaceState(null, "", "#explore");
  onlySaved = false;
  switchView("Grid");
};
$("heat").onclick = () => {
  heat = !heat;
  rememberDisplay();
  render();
};
$("cols").oninput = () => {
  save("cols", +$("cols").value);
  render();
};
$("limit").onchange = $("sort").onchange = () => {
  rememberDisplay();
  page = 1;
  render();
};
let timer;
let layoutWidth = innerWidth;
window.onresize = () => {
  // Mobile browser bars and keyboards change height while the list is in use.
  if (layoutWidth === innerWidth) return;
  layoutWidth = innerWidth;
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
  if (action === "share") {
    const r = byId(id);
    return shareVenue(null, r, r.date, r);
  }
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
  initPickers(icon, $("content"));
  $("modal").showModal();
  $("modal").scrollTop = 0;
}
$("dismiss").onclick = () => $("modal").close();
const explanation =
  "<p>For a matched room model, MovieSeats scores the screen’s horizontal span, vertical viewing angle and distance from the center line. It favors roughly 50° of screen width (60° for IMAX) and little head tilt. These targets are estimates. Other rooms use the seating chart and your ideal row, or about 62% back. Obstructions and seat condition are unknown.</p><p>The room score starts at 50. Listed premium formats add 20, recliners 15, laser projection 10 and Atmos or Dolby Cinema sound 5. Missing amenities earn no bonus. This is an estimate based on the listing.</p><p>Match combines seat and room scores, available percentage, distance for ZIP searches, and your zone and recliner preferences. Adjust their weights under Advanced preferences. An unavailable seat may be held or blocked.</p>";
$("about").onclick = () => modal("How we rank a showing", explanation);
function groupOptions(r) {
  return r.groups
    .map((g, i) =>
      option(
        groupLabel(g) +
          (g.split ? " · " + placementName(g) : "") +
          (g.outsideCenter ? " · Outside center" : "") +
          " · " +
          Math.round(g.score) +
          "% match",
        i,
      ),
    )
    .join("");
}
function roomDetails(map) {
  const profile = map.profile;
  if (!profile) return "";
  const [width, height] = profile.screen;
  const source =
    profile.centers || profile.geometry ? "Seat Viewpoint" : "PremiumCinemaIQ";
  const note = detailed(map)
    ? "Each seat’s view is calculated from the published screen size, the live seat chart and a third-party model of the rows. That model leaves out row I. We added it, so rows I to M could be off by about one row. Nobody has measured this room for us, and railings aren’t included."
    : map.optics
    ? "Distances and angles are modeled at the center of each row. MovieSeats adjusts scores for off-center seats. These estimates do not account for railings or other obstructions." +
      (map.layout.seats.length !== profile.seats
        ? " The model lists " +
          profile.seats +
          " seats. The live chart shows " +
          map.layout.seats.length +
          "."
        : "")
    : profile.centers || profile.geometry
      ? "The live chart differs from the published model. Scores use the live layout."
      : "The screen size is from a third-party listing. No row angles are available, so scores use the live layout.";
  return `<details class="roomInfo"><summary>${detailed(map) ? "Detailed view" : map.optics ? "Modeled view" : "Layout estimate"} · ${length(width, height)} screen</summary>
    <p>${note} <a href="${esc(profile.source)}" target="_blank" rel="noopener noreferrer">${source} ↗</a></p></details>`;
}
// Rooms where every seat has its own calculated view.
const detailed = (map) => !!(map.optics && map.profile?.geometry);
function seatStats(seat) {
  const { meters, span, top, side, scores } = seat.view;
  const off = Math.round(Math.abs(side));
  const stat = (label, value, detail, score) =>
    `<div><dt>${label}</dt><dd>${value}</dd><small${score === undefined ? "" : ` style="--c:${qualityBand(score).color}"`}>${detail}</small></div>`;
  return `<p>${viewReason(seat.view)}</p><dl>${
    stat("To the screen", length(meters), "Estimated") +
    stat("Screen fills", Math.round(span) + "°", "Size " + scores.size + "/100", scores.size) +
    stat("Look up", Math.round(top) + "°", "Neck " + scores.neck + "/100", scores.neck) +
    stat(
      "Off center",
      off ? off + "° " + (side < 0 ? "left" : "right") : "None",
      "Centered " + scores.center + "/100",
      scores.center,
    )
  }</dl>`;
}
function centerMetrics(map, seat) {
  const view = map.optics[seat.index];
  const tilt = Math.round(view.tilt);
  return (
    "Row " +
    esc(map.rows[seat.index].label) +
    " center · ≈ " +
    length(view.meters) +
    " away · " +
    Math.round(view.span) +
    "° wide · " +
    (tilt === 0 ? "level" : Math.abs(tilt) + "° " + (tilt > 0 ? "up" : "down"))
  );
}
function shareVenue(button, venue, date, show) {
  const url = new URL(location.pathname, location.origin);
  url.search = venueQuery(venue, date, show);
  if (!sharedVenue(url.search)) {
    if (button) button.hidden = true;
    else modal("Share showtime", "<p>This listing is missing details needed to share it.</p>");
    return;
  }
  const caption = [show && title(show.movieTitle), venue.name, day(date), show?.displayTime].filter(Boolean).join(" · ");
  const panel = document.createElement("div");
  panel.className = "venueShare";
  panel.innerHTML = `<strong>${esc(caption)}</strong>
    <input readonly aria-label="Share link">
    <div class="line"><button type="button" class="primary">Copy link</button>
    ${navigator.share ? '<button type="button" data-send>Share via…</button>' : ""}</div>
    <small role="status">Availability is checked when the link opens.</small>`;
  const input = panel.querySelector("input"), status = panel.querySelector("small");
  input.value = url.href;
  input.onclick = () => input.select();
  panel.querySelector("button").onclick = async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = "Link copied. Ready to paste.";
    } catch {
      input.focus();
      input.select();
      status.textContent = "Use Copy on your device to copy the selected link.";
    }
  };
  const send = panel.querySelector("[data-send]");
  if (send) send.onclick = async () => {
    try {
      await navigator.share({title:caption, url:url.href});
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = "Use Copy link instead.";
    }
  };
  if (!button) {
    modal("Share showtime", "");
    $("content").append(panel);
    panel.querySelector("button").focus();
    return;
  }
  panel.hidden = true;
  button.setAttribute("aria-expanded", "false");
  button.parentElement.after(panel);
  button.onclick = () => {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) panel.querySelector("button").focus({preventScroll:true});
  };
}
function inspect(r) {
  const map = r.map;
  const room = map.room != null ? "Auditorium " + esc(map.room) : "This layout";
  const estimated = map.rows.reduce((best, row) =>
    Math.abs(row.depth - defaultDepth) < Math.abs(best.depth - defaultDepth)
      ? row
      : best,
  );
  const idealOptions =
    option("Auto · " + estimated.label, "") +
    map.rows.map((row, i) => option("Row " + row.label, i)).join("");
  const legend = bands
    .map(
      ({ name, color, min }, i) =>
        `<span style="--c:${color}">${name} ${i ? min + "–" + (bands[i - 1].min - 1) : min + "+"}</span>`,
    )
    .join("");
  const hint =
    (phone.matches ? "Tap" : "Hover or tap") +
    " a seat for its " +
    (detailed(map)
      ? "view."
      : map.optics
        ? "score and row angles."
        : "estimated score.");
  modal(
    r.name,
    `<div class="showShareBar"><strong>${esc(title(r.movieTitle))}</strong><button type="button" class="link" id="shareShowing">Share showtime</button></div>
    <p class="showDetail">${day(r.date)} · ${r.displayTime} · ${esc(r.address)}</p>${badges(r)}
    <div class="line mapTools"><div><b>${room}</b><small>${map.rows.length} rows · ${map.layout.seats.length} seats${map.profile ? "" : " · Layout estimate"}</small></div>
    <div class="segments" aria-label="Map colors" role="group"><button id="colors">Seat quality</button><button id="availability">Availability</button></div>
    <button class="link" id="wide" aria-pressed="false">${phone.matches ? "Zoom in" : "Expand"}</button></div>
    ${roomDetails(map)}
    ${detailed(map) ? `<div class="segments viewModes" id="viewModes" aria-label="Heat map shows" role="group">${viewModes.map(([id, name]) => `<button type="button" data-view="${id}">${name}</button>`).join("")}</div>` : ""}
    <div class="map"><canvas id="big" aria-label="Seat map for ${room}"></canvas></div>
    <div class="legend" id="qualityKey">${legend}</div>
    <div class="legend" id="mapKey"><span id="groupKey" style="--c:${seatColors.chosen}">Your group</span><span id="availableKey" style="--c:${seatColors.available}">Available</span><span id="takenKey" class="symbolKey" style="--c:${seatColors.muted}"><canvas aria-hidden="true"></canvas>Unavailable</span><span id="fadedKey" class="symbolKey" hidden>Faded seats are taken</span><span class="symbolKey"><canvas id="wheelKey" aria-hidden="true"></canvas>Wheelchair</span><span class="symbolKey"><canvas id="companionKey" aria-hidden="true"></canvas>Companion</span></div>
    <div class="line rowSettings"><div><p id="peek">${hint}</p><small id="rowMetrics"></small><div id="seatStats"></div></div><label ${map.optics || r.viewOnly ? "hidden" : ""}>Ideal row<select id="idealRow" aria-label="Ideal row for this layout">${idealOptions}</select></label></div>
    <small id="profileStatus" role="status"></small>
    <div class="line booking"><select aria-label="Matching seat groups" id="group">${groupOptions(r)}</select>${link(r)}</div>
    <div class="scoreline" id="breakdown"></div><p>${esc(r.amenities)} · ${Math.round(r.busy)}% unavailable · Checked ${new Date(map.checked * 1000).toLocaleTimeString()}</p>
    ${r.viewOnly ? "" : `<details><summary>How we scored this showing</summary>${explanation}</details>`}`,
  );
  shareVenue($("shareShowing"), r, r.date, r);
  const takenKey = $("takenKey").querySelector("canvas");
  drawKey(takenKey, takenSymbol(r.movieTitle));
  drawKey($("wheelKey"), "wheelchair");
  drawKey($("companionKey"), "companion");
  // Detailed rooms open on their heat map.
  let hot = detailed(map) && r.groups.length > 0,
    mode = "overall";
  const describe = (seat) => {
    if (detailed(map)) $("seatStats").innerHTML = seatStats(seat);
    else if (map.optics) $("rowMetrics").innerHTML = centerMetrics(map, seat);
  };
  $("idealRow").value = map.ideal ?? "";
  syncPickers();
  const saveRoom = async () => {
    const status = $("profileStatus");
    status.textContent = "";
    const saved = await auditoriums.save(r, map, map.ideal);
    if (!saved)
      status.textContent = "Preferences are available for this session only.";
    else if (map.ideal !== null)
      status.textContent = "Saved for this layout in this browser.";
  };
  if (r.agent) $("idealRow").closest("label").hidden = true;
  if (!map.optics && !r.agent) saveRoom();
  const seatLine = (seat) => {
    const access =
      seat.type === "wheelchair"
        ? "Wheelchair"
        : seat.type === "companion"
          ? "Companion"
          : "";
    const open = seat.status === "A";
    const status = !open
      ? (access ? access + " · " : "") + "Unavailable"
      : access
        ? access + " · Available"
        : !r.groups.length || r.groups.some((g) => g.group.includes(seat))
          ? "Available"
          : "Outside matching groups";
    // A detailed view is worth reading even when the seat is taken.
    const score =
      open || seat.view
        ? qualityBand(seat.quality).name + " · " + seat.quality + "/100 · "
        : "";
    return seat.id + " · " + score + status;
  };
  const update = () => {
    const g = r.groups[+$("group").value];
    if (g && $("peek").textContent === hint) {
      const seat = g.group[Math.floor((g.group.length - 1) / 2)];
      describe(detailed(map) ? seat : g.group[0]);
      if (detailed(map)) $("peek").textContent = seatLine(seat);
    }
    $("breakdown").innerHTML = g
      ? `<b>Seat ${g.seat}/100</b><b>Room ${r.room}/100</b><b>Match ${Math.round(g.score)}%</b>${g.split ? `<b>${placementName(g)}${g.closeness ? " · " + g.closeness + "% closeness" : ""}</b>` : ""}`
      : r.viewOnly
        ? `<b>${openSeats(map.layout.seats)}</b>`
        : map.layout.seats.some((s) => s.status === "A")
        ? "No seats match your current preferences. You can still browse the full map."
        : "No seats are currently marked available.";
    $("groupKey").hidden = !g;
    $("group").disabled = !g;
    $("groupPicker").hidden = !g;
    $("qualityKey").hidden = !hot;
    $("availableKey").hidden = hot;
    takenKey.hidden = hot;
    $("takenKey").classList.toggle("symbolKey", !hot);
    $("takenKey").hidden = hot && detailed(map);
    $("fadedKey").hidden = !hot || !detailed(map);
    for (const [id, on] of [
      ["colors", hot],
      ["availability", !hot],
    ]) {
      $(id).classList.toggle("active", on);
      $(id).setAttribute("aria-pressed", on);
    }
    if (detailed(map)) {
      $("viewModes").hidden = !hot;
      for (const b of $("viewModes").children) {
        b.classList.toggle("active", b.dataset.view === mode);
        b.setAttribute("aria-pressed", b.dataset.view === mode);
      }
    }
    draw($("big"), r, hot && (detailed(map) ? mode : true), true, g?.group ?? []);
  };
  if (detailed(map))
    $("viewModes").onclick = (e) => {
      const next = e.target.closest("button")?.dataset.view;
      if (!next) return;
      mode = next;
      update();
    };
  $("idealRow").onchange = () => {
    const ideal =
      $("idealRow").value === "" ? null : Number($("idealRow").value);
    const related = new Set([
      map,
      ...maps.values(),
      ...(backup.maps?.values() ?? []),
      ...(backup.original?.maps.values() ?? []),
    ]);
    for (const item of related)
      if (item.roomKey === map.roomKey) scoreSeats(item, ideal);
    saveRoom();
    render();
    const updated = r.agent ? r : byId(r.id);
    r = updated || { ...r, groups: [] };
    $("group").innerHTML = groupOptions(r);
    $("peek").textContent = hint;
    update();
    syncPickers();
    if (!onHome() && !backup.visible && !busy) prepareAlternatives();
  };
  const zoomLabel = () => {
    const wide = $("modal").classList.contains("wide");
    $("wide").textContent = phone.matches
      ? wide
        ? "Zoom out"
        : "Zoom in"
      : wide
        ? "Shrink"
        : "Expand";
    $("wide").setAttribute("aria-pressed", wide);
  };
  $("wide").onclick = () => {
    const wide = $("modal").classList.toggle("wide");
    zoomLabel();
    update();
    if (wide) centerZoom();
  };
  function centerZoom() {
    if (phone.matches && $("modal").classList.contains("wide")) {
      const canvas = $("big"),
        pane = canvas.parentElement;
      const group = r.groups[+$("group").value]?.group;
      const middle = group?.[Math.floor(group.length / 2)];
      const spot = canvas.position?.(middle);
      pane.scrollLeft =
        (spot?.x ?? canvas.clientWidth / 2) - pane.clientWidth / 2;
      pane.scrollTop =
        (spot?.y ?? canvas.clientHeight / 2) - pane.clientHeight / 2;
    }
  }
  $("group").onchange = () => {
    $("peek").textContent = hint;
    update();
    centerZoom();
  };
  $("colors").onclick = () => {
    hot = true;
    update();
  };
  $("availability").onclick = () => {
    hot = false;
    update();
  };
  $("big").onpointermove = $("big").onclick = (e) => {
    if (e.type === "pointermove" && e.pointerType === "touch") return;
    const seat = $("big").locate?.(e.offsetX, e.offsetY);
    if (!seat) return;
    const index = r.groups.findIndex((g) => g.group.includes(seat));
    describe(seat);
    $("peek").textContent = seatLine(seat);
    if (e.type === "click" && index >= 0) {
      $("group").value = index;
      syncPickers();
      update();
    }
  };
  update();
  const ro = new ResizeObserver(() => {
    if ($("big")) {
      zoomLabel();
      update();
    }
  });
  ro.observe($("big"));
  $("modal").onclose = () => {
    ro.disconnect();
    $("modal").classList.remove("wide");
  };
}
$("draw").onclick = () => {
  const draft = [...cells];
  let selected = zone;
  modal(
    "Where to sit",
    `
    <div id="zones" class="segments">${Object.entries(positions)
      .map(([key, [name]]) => `<button data-zone="${key}">${name}</button>`)
      .join("")}</div>
    <p id="zoneHint"></p>
    <div class="segments" id="brush"><button class="active">Ideal</button><button>Acceptable</button><button>Avoid</button><button>Erase</button></div>
    <div class="screen">SCREEN</div><div id="canvasGrid"></div>
    <div class="line"><button id="clear">Clear</button><button class="primary" id="apply">Apply</button></div>`,
  );
  function preview(key) {
    selected = key;
    const custom = key === "custom";
    all("#zones button").forEach((b) => {
      const active = b.dataset.zone === key;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active);
    });
    $("zoneHint").textContent = positions[key][1];
    $("brush").hidden = !custom;
    $("clear").textContent = custom ? "Clear" : "Cancel";
    $("canvasGrid").innerHTML = draft
      .map((v, i) =>
        custom
          ? `<button aria-label="Row ${1 + Math.floor(i / 16)}, column ${(i % 16) + 1}" data-index="${i}" data-v="${v}"></button>`
          : `<i data-v="${Number(presetCell(key, i))}"></i>`,
      )
      .join("");
  }
  $("zones").onclick = (e) => {
    if (e.target.dataset.zone) preview(e.target.dataset.zone);
  };
  preview(selected);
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
    if (selected !== "custom") return $("modal").close();
    draft.fill(0);
    all("#canvasGrid button").forEach((b) => (b.dataset.v = 0));
  };
  $("apply").onclick = () => {
    cells = draft;
    setZone(
      selected === "custom" && !cells.some(Boolean) ? "anywhere" : selected,
    );
    $("modal").close();
    rememberFilters();
    if ($("filters").reportValidity()) search(false, false, true);
  };
};
const quickFields = [
  "start",
  "end",
  "preferredDate",
  "earliest",
  "latest",
  "recline",
  "crowd",
  "skip",
  "minSeat",
  "minRoom",
];
const quickChecks = ["strictTime", ...Object.keys(checks)];
function quickSettings() {
  const { movie, brands, theaters } = currentMovie();
  return {
    movie,
    brands,
    theaters,
    preferredFormats,
    picks,
    excluded,
    areas,
    zip: $("zip").value,
    radius: $("radius").value,
    zone,
    party: +$("party").value,
    layouts: Object.keys(arrangements).filter((k) => flex[k]),
    rows: flex.rows,
    spaces: flex.spaces,
    minBlock: flex.minBlock,
    ...Object.fromEntries(quickFields.map((k) => [k, $(k).value])),
    ...Object.fromEntries(quickChecks.map((k) => [k, $(k).checked])),
  };
}
function chatRows() {
  const shown = matched.filter(
    (r) =>
      !hidden.has(r.id) &&
      (!onlySaved || favorites.has(r.id)) &&
      (view !== "Compare" || compare.has(r.id)),
  );
  return shown.sort(
    (a, b) => Number(compare.has(b.id)) - Number(compare.has(a.id)),
  );
}
const agentBoard = document.createElement("div");
agentBoard.id = "agentBoard";
agentBoard.hidden = true;
$("movieInfo").after(agentBoard);
function paintAgent(state, { running = false, stop } = {}) {
  const last = board;
  if (!state && !last) return;
  board = state && { state, running, stop };
  const main = document.querySelector("main");
  main.classList.toggle("agentActive", !!board);
  agentBoard.hidden = !board;
  if (!board) {
    // Back to the manual search, exactly as it was left.
    page = 1;
    if (activeShow) render();
    else search(false, false, true);
    return;
  }
  if (last?.state !== state) {
    page = 1;
    onlySaved = false;
    displayOrder = new Map();
    if (view === "Compare") view = "Grid";
  }
  settleCards(() => render(running));
  const { p } = state;
  const titles = unique(
    (results.length ? results : state.candidates).map((r) => title(r.movieTitle)),
  );
  if (!running) {
    for (const name of titles.slice(0, 3)) track("movie", name);
    for (const f of p.picks ?? []) track("format", f);
  }
  const html = hero(
    state.shows.get(results[0]?.id) ?? state.candidates[0],
    {
      eyebrow:
        "AI search · " +
        esc(p.areas.length ? p.areas.join(", ") : p.zip + " · " + p.radius + " mi"),
      heading:
        titles.length > 2
          ? titles[0] + " and " + (titles.length - 1) + " more"
          : titles.join(" · "),
      start: p.start,
      end: p.end,
      seats: seatCount(+p.party, p.blocks || p.layouts.length),
    },
  );
  if (agentBoard.dataset.html !== html) {
    agentBoard.dataset.html = html;
    agentBoard.innerHTML = html;
    agentBoard.firstElementChild.insertAdjacentHTML(
      "beforeend",
      '<button class="link" id="resumeChat">Open chat</button>',
    );
    $("resumeChat").onclick = () => $("quick").click();
  }
}
const agent = createAgent({
  seed: () =>
    structuredClone({
      ...quickSettings(),
      cells,
      blocks: "",
      bounds: "",
      objective: "",
    }),
  source: () => ({
    shows: catalog,
    key: listingKey,
    time: listingTime,
    maps,
    rows: chatRows().filter(venueFilter()),
    stats: {
      checked: maps.size,
      candidates: candidates.length,
      remaining: candidates.length - maps.size,
      searching: busy,
      alternatives: backup.visible,
    },
  }),
  brand,
  today,
  auditoriums,
  listingQuery,
  paint: paintAgent,
  inspect,
});
let chat;
const chatSizer = document.createElement("div");
chatSizer.id = "chatSizer";
chatSizer.tabIndex = 0;
chatSizer.title = "Drag to resize the chat";
for (const [name, value] of Object.entries({
  role: "separator",
  "aria-orientation": "vertical",
  "aria-label": "Chat width",
}))
  chatSizer.setAttribute(name, value);
document.querySelector(".shell main").before(chatSizer);
sizeChat(document.querySelector(".shell"), chatSizer, () => render());
const aiOpen = () => document.body.classList.contains("chatting");
function showMode(ai) {
  document.body.classList.toggle("chatting", ai);
  $("filters").hidden = ai;
  $("aiMode").setAttribute("aria-pressed", ai);
  $("filterMode").setAttribute("aria-pressed", !ai);
  save("searchMode", ai ? "ai" : "filters");
}
// Both searches stay as they were. Switching only changes which one shows.
function leaveChat() {
  if (!aiOpen()) return;
  if (!chat.hide()) {
    chat.close();
    chat = null;
  }
  showMode(false);
  if (board) paintAgent(null);
  else render();
}
function showChatResults() {
  $("phoneFilters").close();
  scrollTo(0, 0);
}
function openAi() {
  document.body.classList.remove("collapsed");
  if (phone.matches && !$("phoneFilters").open) $("phoneFilters").showModal();
  if (aiOpen()) {
    $("prompt").focus();
    return;
  }
  showMode(true);
  agent.resume();
  if (chat) chat.show();
  else
    chat = openChat({
      icon,
      api,
      ...agent,
      today,
      working: (on) =>
        document.querySelector("main").classList.toggle("looking", on),
      showResults: showChatResults,
    });
  render();
}
$("filterMode").onclick = leaveChat;
$("aiMode").onclick = openAi;
$("quick").onclick = () => {
  if (onHome()) enterSearch(false);
  if (hosted) return openAi();
  modal(
    "Quick search",
    '<p>This local shortcut recognizes movie titles, group sizes, chains, formats and seat positions. Use the Cloudflare version for chat.</p><textarea id="prompt" rows="4" maxlength="600" placeholder="Dune, 3 seats together, AMC, IMAX, center, prefer recliners"></textarea><p id="note"></p><button class="primary" id="fill">Fill in filters</button>',
  );
  $("fill").onclick = async () => {
    const text = $("prompt").value.trim();
    if (!text) return;
    $("fill").disabled = true;
    try {
      const find = (re) => text.match(re)?.[1];
      const data = {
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
      for (const [value, id] of [[data.brand, "brands"]]) {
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
      if (data.recline === "prefer") $("recline").value = "prefer";
      const wanted = data.formats ?? [];
      if (wanted.length) {
        const rows = scopedRows();
        picks = [];
        for (const name of wanted) {
          const alias =
            { dolby: "Dolby Cinema", xd: "Cinemark XD", xl: "XL at AMC" }[
              String(name).toLowerCase()
            ] || String(name);
          const tags = Object.values(categories)
            .flat()
            .filter(
              (t) =>
                alias.toLowerCase().includes(t.toLowerCase()) &&
                rows.some((s) => attributes(s).has(t)),
            );
          if (tags.length) picks.push(...tags);
          else missing.push(name);
        }
      }
      excluded = excluded.filter((tag) => !picks.includes(tag));
      if (["center", "back", "aisle", "anywhere"].includes(data.zone))
        setZone(data.zone);
      if (
        Number.isInteger(+data.party) &&
        +data.party >= 1 &&
        +data.party <= 12
      )
        partySize(+data.party);
      $("crowd").oninput();
      markAdvanced();
      labels();
      reprioritize();
      if (data.formats) showSection("priorities");
      document.body.classList.remove("collapsed");
      rememberFilters();
      rememberDisplay();
      $("modal").close();
      if (phone.matches) openFilters();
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
// The movie dropdown temporarily contains a loading or retry placeholder.
// Keep the last real selection until the new catalog can validate it.
function currentMovie() {
  const movie = $("movie").value;
  if (!movie || movie === "retry")
    return movieSettings(savedSearch, savedSearch.movie ?? stored("movie", ""));
  return {
    movie,
    brands: selected("brands"),
    theaters: all("#theaters :checked").map((t) => t.value),
    picks: [...picks],
  };
}
const advancedFields = all("#advanced input, #advanced select");
function rememberFilters() {
  showPlace();
  const advanced = {};
  for (const field of advancedFields) {
    advanced[field.id] =
      field.type === "checkbox"
        ? field.checked
        : field.validity.valid
          ? field.value
          : savedSearch.advanced?.[field.id];
  }
  const values = Object.fromEntries(
    ["start", "end", "preferredDate", "earliest", "latest"].map((id) => [
      id,
      $(id).value,
    ]),
  );
  savedSearch = {
    ...currentMovie(),
    excluded,
    preferredFormats,
    ...values,
    strictTime: $("strictTime").checked,
    customDates: !$("dates").hidden,
    zip: /^\d{5}$/.test($("zip").value) ? $("zip").value : savedSearch.zip,
    radius: $("radius").value,
    areas,
    lastAreas,
    located,
    party: +$("party").value,
    flex,
    zone,
    cells,
    advanced,
    section: document
      .querySelector('.filterTabs [aria-pressed="true"]')
      ?.getAttribute("aria-controls"),
  };
  if (!sharedTab) save(settingsKey, savedSearch);
}
function rememberDisplay() {
  save("movieseats.display.v1", {
    sort: $("sort").value,
    limit: $("limit").value,
    heat,
    collapsed: document.body.classList.contains("collapsed"),
  });
}
function restoreFilters() {
  for (const field of advancedFields) {
    const value = savedSearch.advanced?.[field.id];
    if (field.type === "checkbox") {
      if (typeof value === "boolean") field.checked = value;
    } else if (typeof value === "string") {
      const fallback = field.value;
      field.value = value;
      if (!field.validity.valid || !field.value) field.value = fallback;
    }
  }
  const { party, section } = savedSearch;
  partySize(Number.isInteger(party) && party >= 1 && party <= 12 ? party : 2);
  const saved = savedZone(savedSearch);
  cells = saved.cells;
  setZone(saved.zone);
  $("crowd").oninput();
  for (const [id, value] of Object.entries(schedule(savedSearch, today))) {
    if (id === "strictTime") $(id).checked = value;
    else $(id).value = value;
  }
  for (const id of ["sort", "limit"]) {
    if ([...$(id).options].some((o) => o.value === display[id]))
      $(id).value = display[id];
  }
  if (shared) $("sort").value = shared.sort;
  document.body.classList.toggle(
    "collapsed",
    !shared && display.collapsed === true,
  );
  initFilters(savedSearch.customDates === true);
  if (["basic", "priorities", "advanced"].includes(section))
    showSection(section);
  markAdvanced();
  initPickers(icon);
  locationMode(initialAreas);
  updatePriority();
}
restoreFilters();
arrangeControls();
showPlace();
// Save edits even when the user reloads before pressing Find seats. Modal
// drafts are committed by their own Apply handlers.
$("filters").addEventListener("input", (event) => {
  if (event.target.matches('#zip, input[type="range"], input[type="number"]'))
    rememberFilters();
});
$("filters").addEventListener("change", rememberFilters);
$("filters").addEventListener("click", (e) => {
  if (
    e.target.closest(
      "#brands button, .filterTabs button, #dateOptions button, #minus, #plus",
    )
  )
    rememberFilters();
});
$("theaters").addEventListener("change", rememberFilters);
if (sharedTab) {
  const notice = document.createElement("div");
  notice.className = "sharedNotice line";
  notice.textContent =
    shareError || "Shared search · Your saved filters are unchanged.";
  const home = document.createElement("a");
  home.href = location.pathname + "#explore";
  home.textContent = "My search";
  notice.append(home);
  $("movieInfo").before(notice);
}
const shell = document.querySelector(".shell");
const onHome = () => !$("home").hidden;
let homepage;
function enterSearch(saved, selection) {
  homepage?.stop();
  cancelListing?.();
  document.body.classList.remove("browsing");
  $("home").hidden = true;
  shell.hidden = false;
  $("homeLink").removeAttribute("aria-current");
  $("theaterLink").removeAttribute("aria-current");
  $("explore").classList.toggle("active", !saved);
  $("saved").classList.toggle("active", saved);
  history.pushState(null, "", location.pathname + (saved ? "#saved" : "#explore"));
  scrollTo(0, 0);
  if (!selection) return search(false, true, false, saved);

  // Use the exact listing set already loaded for this date and area.
  const { data, start, end, movie, theater } = selection;
  $("start").value = start;
  $("end").value = end;
  syncSchedule();
  catalog = Object.assign(data.shows, { soon: data.soon ?? [] });
  place = data.place;
  listingKey = key();
  listingTime = Date.now();
  populateMovies();
  $("movie").value = movie;
  picks = [];
  choices();
  for (const input of all("#theaters input"))
    input.checked = input.value === theater;
  showSection("basic");
  syncPickers();
  fromHome = true;
  search(false, true);
}

// Home and theater pages only show which seats are open, with no matching.
async function checkShowing(show, signal) {
  let map;
  if (hosted) {
    await loadMaps([show.id], false, signal, (value) => (map = value));
  } else {
    const res = await api("maps", { ids: [show.id], refresh: false }, signal);
    map = JSON.parse((await res.text()).trim());
  }
  // Fandango gives no seat map once a showing sells out.
  if (map?.soldOut) return { ...show, soldOut: true };
  if (!map?.layout) throw Error("Map unavailable");
  await auditoriums.ready;
  prepare(map);
  auditoriums.apply(show, map);
  return { ...show, map, busy: map.busy, groups: [], viewOnly: true };
}

if (!sharedTab && !["#explore", "#saved"].includes(location.hash)) {
  document.body.classList.add("browsing");
  $("home").hidden = false;
  const inDirectory = !!venueLink || /^#theaters(?:\/|$)/.test(location.hash);
  $(inDirectory ? "theaterLink" : "homeLink").setAttribute("aria-current", "page");
  const createPage = inDirectory ? createTheaters : createHome;
  homepage = createPage({
    icon, esc, title, today, modal, inspect, checkShowing, link, shareVenue, venueLink,
    located: () => located, askLocation: openPlace, captionAllowed, choose: (selection) => enterSearch(false, selection),
    locationName: () => areas.length ? areaLabel(areas) : $("zip").value,
    load: async (start, end, venueZip) => {
      const query = venueZip ? listingQuery({areas: [], zip: venueZip, radius: 25, start, end}) : listingQuery({areas, zip: $("zip").value, radius: $("radius").value, start, end});
      const data = hosted || areas.length ? await loadDays(query + (inDirectory ? "&guide=1" : "&wide=1")) : await (await api("shows?" + query)).json();
      if (located && !venueZip) notePlace(data.place);
      return data;
    },
    loadAround: (zip, start, end) =>
      loadDays(listingQuery({ areas: [], zip, radius: "15", start, end })),
  });
} else {
  shell.hidden = false;
  if (shareError) $("progress").textContent = "Choose My search or set new filters to continue.";
  else search(false, true, false, location.hash === "#saved");
  if (hosted && !sharedTab && location.hash !== "#saved" && !phone.matches &&
      !document.body.classList.contains("collapsed") &&
      stored("searchMode", "filters") === "ai") openAi();
}
if (hosted) {
  startVisits(() => {
    if (!onHome()) return aiOpen() ? "AI search" : location.hash === "#saved" ? "Saved" : "Explore";
    if (/\/rooms(\/|$)/.test(location.hash)) return "Room";
    if (venueLink && !location.hash) return "Theater";
    return /^#theaters\//.test(location.hash) ? "Theater" : location.hash === "#theaters" ? "Theaters" : "Home";
  });
  const ticket = (e) => {
    const film = e.target.closest?.("a[data-film]")?.dataset.film;
    if (film) track("ticket", title(film));
  };
  document.addEventListener("click", ticket);
  document.addEventListener("auxclick", (e) => e.button === 1 && ticket(e));
}
window.addEventListener("popstate", () => {
  if (onHome() && homepage?.navigate && /^#theaters(?:\/|$)/.test(location.hash)) return homepage.navigate();
  if (!sharedTab && !location.hash.startsWith("#search=")) location.reload();
});
