import { venueQuery, isSharedShowing } from "./venue-share.mjs";
import { showRooms, roomLinks } from "./auditoriums.js";
import { buildDirectory, venueSlug } from "./theater-guide.mjs";
import { save, stored } from "./settings.mjs";

const $ = (id) => document.getElementById(id);
const count = (n, label) => n + " " + label + (n === 1 ? "" : "s");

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
  checkShowing,
  inspect,
  locationName,
  link,
  shareVenue,
  venueLink,
}) {
  const root = $("home");
  const profileId = () =>
    !location.hash && venueLink
      ? venueSlug(venueLink.venue, venueLink.address)
      : location.hash.slice("#theaters/".length).split("/")[0];
  const saved = stored("movieseats.venues", []);
  const favorites = new Set(Array.isArray(saved) ? saved : []);
  const dates = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(today) + 86400000 * i).toISOString().slice(0, 10),
  );
  let directory = [],
    data,
    date = venueLink?.day >= today ? venueLink.day : today,
    venueZip = venueLink?.zip,
    pending = venueLink,
    filter = "All",
    query = "",
    request = 0,
    controller,
    lastScroll = 0;
  if (!dates.includes(date)) dates.push(date);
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
  let releaseRoom;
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
          <div class="vgActions"><a href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}" target="_blank" rel="noopener noreferrer">${icon("arrow-up-right")}Directions</a>${favorite(v, true)}<button type="button" id="shareVenue">Share theater</button>${v.rooms.length ? `<a class="hallLink" href="#theaters/${v.slug}/rooms">${icon("armchair", 18)}Auditoriums</a>` : ""}</div>
        </div>
      </div>
      <div class="vgTabs" role="group" aria-label="Theater details">
      <button aria-pressed="true" data-tab="times">Showtimes</button>
      ${v.rooms.length ? '<button aria-pressed="false" data-tab="rooms">Auditoriums</button>' : ""}
      <button aria-pressed="false" data-tab="info">Theater info</button></div>
      <div class="vgLayout" data-tab="times"><section class="vgSchedule"><h2>Showtimes</h2>
        ${dayBar()}<p>Select a showtime to open its seat map.</p>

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
        ${v.rooms.length ? `<section><h2>Auditoriums</h2>${roomLinks(v, esc, icon, true)}</section>` : ""}
      </div></div>
    </section>`;

    shareVenue($("shareVenue"), v, date);
    const selected = root.querySelector("[data-day][aria-pressed=true]");
    selected.parentElement.scrollLeft =
      selected.offsetLeft - selected.parentElement.offsetLeft;
  }
  function navigate() {
    releaseRoom?.();
    releaseRoom = null;
    const slug = profileId();
    if (location.hash && venueLink && location.search)
      history.replaceState(null, "", location.pathname + location.hash);
    if (!data) return;
    if (!slug) return index();
    const v = directory.find((v) => v.slug === slug);
    const [, , section, id] = location.hash.split("/");
    if (v?.rooms.length && section === "rooms")
      releaseRoom = showRooms({
        root,
        v,
        id,
        icon,
        esc,
        checkShowing,
        inspect,
        date,
        dates,
        link,
        showsOn: async (day) => {
          if (day === date) return v.shows;
          const next = await load(day, day);
          return (
            buildDirectory({
              ...next,
              shows: next.shows.filter(captionAllowed),
            }).find((t) => t.slug === v.slug)?.shows ?? []
          );
        },
      });
    else if (v) profile(v);
    else
      root.innerHTML = `<div class="vgEmpty"><h2>This theater isn’t in the current listings.</h2><a class="link" href="#theaters">All theaters</a> <button data-place>Change area</button></div>`;
    scrollTo(0, 0);
  }
  async function refresh(changeArea = true) {
    const seq = ++request;
    controller?.abort();
    controller = new AbortController();
    if (changeArea) {
      pending = venueZip = null;
      query = "";
      filter = "All";
      lastScroll = 0;
      history.replaceState(null, "", location.pathname + "#theaters");
    }
    const y = scrollY;
    const keep = !!profileId() && !!data;
    if (!keep)
      root.innerHTML =
        '<div class="homeLoading" role="status">Finding theaters…</div>';
    else root.querySelector(".vgSchedule")?.setAttribute("aria-busy", "true");
    try {
      const result = await load(date, date, venueZip);
      if (seq !== request) return;
      data = result;
      directory = buildDirectory({
        ...data,
        shows: data.shows.filter(
          (s) => captionAllowed(s) || isSharedShowing(pending, s),
        ),
      });
      navigate();
      const link = pending;
      pending = null;
      if (link?.show && root.querySelector(".vgSchedule")) {
        const v = directory.find((t) => t.slug === profileId());
        const show = v?.shows.find((s) => isSharedShowing(link, s));
        const button =
          show && root.querySelector('[data-show="' + show.id + '"]');
        if (button) {
          button.scrollIntoView({ block: "center" });
          check(v, button);
        } else {
          const notice = document.createElement("p");
          notice.className = "sharedNotice";
          notice.setAttribute("role", "status");
          notice.textContent =
            link.film +
            " · " +
            link.day +
            " · " +
            link.at +
            " is no longer listed. Choose another showtime below.";
          root.querySelector(".vgSchedule").prepend(notice);
        }
      }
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
    status.textContent = "Loading the " + s.displayTime + " seat map…";
    try {
      const result = await checkShowing(s, signal);
      if (!button.isConnected || signal.aborted) return;
      if (result.soldOut) {
        button.classList.add("soldOut");
        button.setAttribute("aria-label", s.displayTime + " · Sold out");
        button.innerHTML = `${esc(s.displayTime)}<small>Sold out</small>`;
        status.textContent = `${s.displayTime} is sold out, so there’s no seat map to show.`;
        return;
      }
      status.textContent = "";
      inspect(result);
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
      if (venueZip && !location.hash)
        history.replaceState(
          null,
          "",
          location.pathname + "?" + venueQuery(v, date),
        );
      return refresh(false);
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
      releaseRoom?.();
      request++;
      controller.abort();
      root.removeEventListener("click", click);
      root.replaceChildren();
      document.title = "MovieSeats";
    },
  };
}
