import { buildDirectory, guideRows } from "./theater-guide.mjs";
import { save, stored } from "./settings.mjs";

const $ = (id) => document.getElementById(id);
const count = (n, label) => n + " " + label + (n === 1 ? "" : "s");
const profileId = () => location.hash.slice("#theaters/".length);
const picture = (m) => /^https:\/\/images\.fandango\.com\//.test(m.poster);
const filters = [
  "All",
  "Favorites",
  "IMAX",
  "Dolby Cinema",
  "Recliners",
  "Room guides",
];

export function createTheaters({
  load,
  esc,
  icon,
  title,
  today,
  askLocation,
  located,
  choose,
  captionAllowed,
  party,
  checkShowing,
  inspect,
  locationName,
}) {
  const root = $("home");
  const saved = stored("movieseats.venues", []);
  const favorites = new Set(Array.isArray(saved) ? saved : []);
  const dates = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(today) + 86400000 * i).toISOString().slice(0, 10),
  );
  let directory = [],
    data,
    date = today,
    filter = "All",
    query = "",
    request = 0,
    controller,
    lastScroll = 0;
  const tags = (labels) =>
    `<span class="formatBadges">${labels.map((f) => `<span class="badge" data-format="${esc(f)}">${esc(f)}</span>`).join("")}</span>`;
  const favorite = (v, full = false) =>
    `<button class="vgSave" data-fav="${v.slug}" aria-pressed="${favorites.has(v.slug)}" aria-label="Favorite ${esc(v.name)}">${icon("bookmark", 18)}${full ? (favorites.has(v.slug) ? "Saved" : "Save theater") : ""}</button>`;
  const art = (v, n = 3) =>
    v.films
      .filter(picture)
      .slice(0, n)
      .map((m) => `<img src="${esc(m.poster)}" loading="lazy" alt="">`)
      .join("");
  const distance = (v) =>
    v.miles != null ? v.miles + " mi" : esc(v.area || "Nearby");
  const dayBar = () =>
    `<div class="vgDates" role="group" aria-label="Showtime date">${dates.map((d, i) => `<button data-day="${d}" aria-pressed="${date === d}">${i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" })}</button>`).join("")}</div>`;
  const locationButton = () =>
    `<button class="vgPlace" data-place>${icon("map-pin")}${esc(data?.place || locationName())}${icon("chevron-down", 15)}</button>`;
  function cards() {
    const needle = query.trim().toLowerCase();
    const list = directory.filter((v) => {
      if (
        needle &&
        ![v.name, v.address, v.area, ...v.formats]
          .join(" ")
          .toLowerCase()
          .includes(needle)
      )
        return false;
      if (filter === "Favorites") return favorites.has(v.slug);
      if (filter === "Room guides") return v.rooms.length > 0;
      return (
        filter === "All" ||
        v.formats.some(
          (f) => f === filter || (filter === "IMAX" && f.startsWith("IMAX ")),
        )
      );
    });
    $("vgTotal").textContent =
      (date === today
        ? "Today"
        : new Date(date + "T12:00:00").toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })) +
      " · " +
      count(list.length, "theater") +
      (list.some((v) => v.miles != null) ? " · Nearest first" : " · A–Z");
    $("vgCards").innerHTML =
      list
        .map((v) => {
          const posters = art(v);
          const features = v.formats.slice(0, 4);
          return `<article class="vgCard">
        <a class="vgCardLink" href="#theaters/${v.slug}">
          <div class="vgVisual">
            <span class="vgDistance">${icon("map-pin", 15)}${distance(v)}</span>
            <strong>${v.films.length ? count(v.films.length, "movie") : "No seat maps"}</strong>
            <span>${v.shows.length ? count(v.shows.length, "showtime") : "View theater info"}</span>
            <div class="vgPosters">${posters || icon("film", 52)}</div>
          </div>
          <div class="vgInfo"><h2>${esc(v.name)}</h2><p>${esc(v.address || v.area || "")}</p>
          ${tags(features)}
          <div class="vgBottom">${v.rooms.length ? `<span>${icon("armchair", 16)}${count(v.rooms.length, "room guide")}</span>` : v.note ? "Visitor guide" : esc(v.area || "Showtimes")} ${icon("chevron-right")}</div></div>
        </a>${favorite(v)}</article>`;
        })
        .join("") ||
      `<div class="vgEmpty"><h2>${filter === "Favorites" ? "No favorites here yet" : "No theaters found"}</h2><p>${filter === "Favorites" ? "Tap a bookmark to save a theater on this device." : "Try another name, filter or search area."}</p><button data-reset>Clear filters</button> <button data-place>Change location</button></div>`;
  }
  function index() {
    document.title = "Theaters · MovieSeats";
    root.innerHTML = `<section class="vg">
      <div class="vgHeading"><div><h1>Theaters</h1>${locationButton()}</div>
      <label class="vgSearch">${icon("search", 19)}<input type="search" id="vgQuery" placeholder="Search theaters, towns or formats" aria-label="Search theaters" value="${esc(query)}"></label></div>
      ${!located() ? '<p class="vgHint">Showing the default New York area. <button class="link" data-place>Set your location</button></p>' : ""}
      <div class="vgTools"><div class="vgChips">${filters.map((f) => `<button data-filter="${f}" aria-pressed="${filter === f}">${f === "Favorites" ? icon("bookmark", 15) : ""}${f}</button>`).join("")}</div><span role="status" id="vgTotal"></span></div>
      <div id="vgCards"></div></section>`;
    $("vgQuery").oninput = (e) => {
      query = e.target.value;
      cards();
    };
    cards();
    scrollTo(0, lastScroll);
  }
  function room(v, i) {
    const r = v.rooms[i],
      rows = guideRows(r);
    const best = rows.reduce((a, b) => (!a || b.score > a.score ? b : a), null);
    const recommended = rows.filter((row) => row.score === best.score);
    const suggestion =
      recommended.length === 1
        ? "row " + best.label
        : "rows " +
          new Intl.ListFormat("en", { type: "disjunction" }).format(
            recommended.map((r) => r.label),
          );
    $("vgRoomInfo").innerHTML = `<div class="vgSpec">
      <strong>${r.screen.join(" × ")} m</strong><span>Screen size</span>
      <strong>${r.seats}</strong><span>Listed seats</span></div>
      ${
        best
          ? `<div class="vgRows"><span class="vgScreen">SCREEN</span>${rows.map((row) => `<div class="${row.score === best.score ? "vgBest" : ""}" title="Row ${row.label} · ${Math.round(row.span)}° horizontal view">${row.label}<i style="--width:${row.score}%"></i>${row.score}</div>`).join("")}</div>
      <p><b>Try ${suggestion} near the center.</b> In row ${best.label}, the screen spans about ${Math.round(best.span)}° from ${best.meters.toFixed(1)} m away.</p>
      <p>Scores estimate the view from the center of each row out of 100. The live layout may differ.</p>`
          : "<p>Row measurements aren’t available for this screen.</p>"
      }
      <a class="link" target="_blank" rel="noopener noreferrer" href="${esc(r.source)}">Screen data ${icon("arrow-up-right", 14)}</a>`;
  }
  function times(movie) {
    const groups = new Map();
    for (const show of movie.shows) {
      const formats = show.formats?.length
        ? show.formats
        : [show.format || "Standard"];
      const key = JSON.stringify(formats);
      if (!groups.has(key)) groups.set(key, { formats, shows: [] });
      groups.get(key).shows.push(show);
    }
    return [...groups.values()]
      .map(
        ({ formats, shows }) => `<div class="vgSession">${tags(formats)}
      <div class="vgTimes">${shows.map((s) => `<button data-show="${esc(s.id)}" aria-label="${esc(s.displayTime + " · " + formats.join(", "))}">${esc(s.displayTime)}</button>`).join("")}</div></div>`,
      )
      .join("");
  }
  function profile(v) {
    document.title = v.name + " · MovieSeats";
    const address = v.address || v.name;
    const tel = String(v.phone || "").replace(/\D/g, "");
    const photos = art(v, 5);
    root.innerHTML = `<section class="vg">
      <div class="vgCrumbs"><a href="#theaters">${icon("chevron-left")}All theaters</a>${locationButton()}</div>
      <div class="vgBanner">
        <div class="vgMontage">${photos}</div>
        <div class="vgIdentity">
          <div class="vgDistance">${icon("map-pin", 16)}${[v.area && v.miles != null ? esc(v.area) : "", distance(v)].filter(Boolean).join(" · ")}</div>
          <h1>${esc(v.name)}</h1><p>${esc(address)}</p>
          <div class="vgActions"><a href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}" target="_blank" rel="noopener noreferrer">${icon("arrow-up-right")}Directions</a>${favorite(v, true)}</div>
        </div>
      </div>
      <div class="vgTabs" role="group" aria-label="Theater details">
      <button aria-pressed="true" data-tab="times">Showtimes</button>
      ${v.rooms.length ? '<button aria-pressed="false" data-tab="rooms">Room guide</button>' : ""}
      <button aria-pressed="false" data-tab="info">Theater info</button></div>
      <div class="vgLayout" data-tab="times"><section class="vgSchedule"><h2>Showtimes</h2>
        ${dayBar()}<p>Select a time to check seats for ${party() === 1 ? "one person" : "your group of " + party()}.</p>

        ${
          v.films
            .map(
              (m, i) => `<article class="vgMovie">
          ${picture(m) ? `<img src="${esc(m.poster)}" loading="lazy" alt="">` : `<span>${icon("film", 28)}</span>`}
          <div><h3>${esc(title(m.title))}</h3><p>${[m.rating, m.runtime, ...m.genres.slice(0, 1)].filter(Boolean).map(esc).join(" · ")}</p>
          ${times(m)}
          <p role="status"></p><button class="link" data-movie="${i}">Compare seats ${icon("chevron-right", 15)}</button></div></article>`,
            )
            .join("") ||
          '<div class="vgEmpty">No reserved showtimes listed for this day. Try another date.</div>'
        }
      </section>
      <div class="vgDetails">
        <section><h2>At this theater</h2>${tags(v.formats)}
        ${v.note ? `<p>${esc(v.note.text)} <a class="link" href="${v.note.source}" target="_blank" rel="noopener noreferrer">Venue guide ${icon("arrow-up-right", 14)}</a></p>` : ""}
        ${
          v.amenities.length
            ? `<ul>${v.amenities
                .filter((a) => !v.formats.includes(a))
                .map((a) => `<li>${icon("check", 14)}${esc(a)}</li>`)
                .join("")}</ul>`
            : ""
        }
        <p>Features vary by auditorium and showing.</p>
        ${tel ? `<a class="link" href="tel:${tel}">${esc(v.phone)}</a>` : ""}
        ${v.url ? `<a class="link" target="_blank" rel="noopener noreferrer" href="${esc(v.url)}">Fandango listing ${icon("arrow-up-right", 14)}</a>` : ""}</section>
        ${v.rooms.length ? `<section><h2>Auditorium guide</h2><div class="vgRooms">${v.rooms.map((r, i) => `<button data-room="${i}" aria-pressed="${i === 0}">${r.room ? "Room " + r.room + " · " : ""}${esc(r.format)}</button>`).join("")}</div><div id="vgRoomInfo"></div></section>` : ""}
      </div></div>
    </section>`;
    if (v.rooms.length) room(v, 0);
    const selected = root.querySelector("[data-day][aria-pressed=true]");
    selected.parentElement.scrollLeft =
      selected.offsetLeft - selected.parentElement.offsetLeft;
  }
  function navigate() {
    const slug = profileId();
    if (!data) return;
    if (!slug) return index();
    const v = directory.find((v) => v.slug === slug);
    if (v) profile(v);
    else
      root.innerHTML = `<div class="vgEmpty"><h2>This theater isn’t in the current listings.</h2><a class="link" href="#theaters">All theaters</a> <button data-place>Change area</button></div>`;
    scrollTo(0, 0);
  }
  async function refresh(changeArea = true) {
    const seq = ++request;
    controller?.abort();
    controller = new AbortController();
    if (changeArea) {
      query = "";
      filter = "All";
      lastScroll = 0;
      history.replaceState(null, "", "#theaters");
    }
    const y = scrollY;
    const keep = !!profileId() && !!data;
    if (!keep)
      root.innerHTML =
        '<div class="homeLoading" role="status">Finding theaters…</div>';
    else root.querySelector(".vgSchedule")?.setAttribute("aria-busy", "true");
    try {
      const result = await load(date, date);
      if (seq !== request) return;
      data = result;
      directory = buildDirectory({
        ...data,
        shows: data.shows.filter(captionAllowed),
      });
      navigate();
      if (keep) scrollTo(0, y);
    } catch (e) {
      if (seq !== request) return;
      root.innerHTML = `<div class="vgEmpty" role="alert">${esc(e.message)} <button data-retry>Retry</button> <button data-place>Change area</button></div>`;
    }
  }
  async function check(v, button) {
    const s = v.shows.find((s) => s.id === button.dataset.show);
    const signal = controller.signal;
    const status = button.closest(".vgMovie").querySelector("[role=status]");
    if (root.querySelector(".vgTimes button:disabled")) return;
    button.closest(".vgSession").append(status);
    button.disabled = true;
    status.textContent = "Checking " + s.displayTime + "…";
    try {
      const r = await checkShowing(s, signal);
      if (!button.isConnected || signal.aborted) return;
      if (r) {
        status.textContent = "";
        inspect(r);
      } else
        status.textContent =
          "No matching seats for " +
          s.displayTime +
          " with your current preferences.";
    } catch {
      status.textContent = "Couldn’t check that seat map. Try again.";
    } finally {
      button.disabled = false;
    }
  }
  function click(e) {
    const b = e.target.closest("button,a");
    if (!b) return;
    const d = b.dataset;
    if (b.matches(".vgCardLink")) lastScroll = scrollY;
    if ("place" in d) return askLocation(() => refresh());
    if ("retry" in d) return refresh(false);
    if ("reset" in d) {
      query = "";
      filter = "All";
      lastScroll = 0;
      return index();
    }
    if (d.filter) {
      filter = d.filter;
      for (const btn of root.querySelectorAll("[data-filter]"))
        btn.setAttribute("aria-pressed", btn === b);
      return cards();
    }
    if (d.fav) {
      if (favorites.has(d.fav)) favorites.delete(d.fav);
      else favorites.add(d.fav);
      save("movieseats.venues", [...favorites]);
      b.setAttribute("aria-pressed", favorites.has(d.fav));
      if (profileId())
        b.innerHTML =
          icon("bookmark", 18) +
          (favorites.has(d.fav) ? "Saved" : "Save theater");
      else if (filter === "Favorites") cards();
      return;
    }
    const v = directory.find((t) => t.slug === profileId());
    if (!v) return;
    if (d.tab) {
      root.querySelector(".vgLayout").dataset.tab = d.tab;
      for (const btn of root.querySelectorAll(".vgTabs button"))
        btn.setAttribute("aria-pressed", btn === b);
      return;
    }
    if (d.day) {
      date = d.day;
      return refresh(false);
    }
    if (d.room) {
      for (const btn of root.querySelectorAll("[data-room]"))
        btn.setAttribute("aria-pressed", btn === b);
      return room(v, +d.room);
    }
    if (d.movie)
      return choose({
        movie: v.films[+d.movie].title,
        theater: v.name,
        start: date,
        end: date,
        data,
      });
    if (d.show) check(v, b);
  }
  root.addEventListener("click", click);
  refresh(false);
  return {
    navigate,
    refresh,
    stop() {
      request++;
      controller.abort();
      root.removeEventListener("click", click);
      root.replaceChildren();
      document.title = "MovieSeats";
    },
  };
}
