import { nearestImax70 } from "./imax70.mjs";
import { discover, featured, topFormats } from "./discovery.mjs";
import { stored, save } from "./settings.mjs";

// Wide artwork for the big cards. Movies without any use their poster.
// `frame` names the crop and title style in home.css. Each picture keeps its
// subject clear of the words along the bottom.
const artwork = new Map([
  [
    "Avengers: Doomsday",
    [
      "https://lumiere-a.akamaihd.net/v1/images/g_disneymovies_avengers_doomsday_12_917b0588.jpeg",
      "irVNGjRFZGk",
      "figure",
    ],
  ],
  [
    "Dune: Part Three",
    ["/dune-standoff.webp", "uJqaGLmZpGo", "standoff"],
  ],
  [
    "The Hunger Games: Sunrise on the Reaping",
    [
      "https://hungergames.movie/assets/img/film/sotr/loading-desktop-sotr-v2.jpg",
      "fS35YSjopjE",
      "emblem",
    ],
  ],
]);
// Dated snapshots, never inferred from seat occupancy or age ratings. Each row
// holds the Rotten Tomatoes page, its Tomatometer and Popcornmeter, then the
// Metacritic page and Metascore. Check the release year on both pages: older
// films share some of these titles.
const reviewed = "Dec 18, 2026";
const reviews = new Map([
  ["Avengers: Doomsday", ["avengers_doomsday", 40, 84, "avengers-doomsday", 38]],
  ["Dune: Part Three", ["dune_part_three", 77, 90, "dune-part-three", 67]],
  [
    "The Hunger Games: Sunrise on the Reaping",
    [
      "the_hunger_games_sunrise_on_the_reaping",
      66,
      94,
      "the-hunger-games-sunrise-on-the-reaping",
      55,
    ],
  ],
  ["Club Kid", ["club_kid", 98, 97, "club-kid", 81]],
  ["Violent Night 2", ["violent_night_2", 42, 81, "violent-night-2", 44]],
  ["Disney's Hexed", ["hexed_2026", 69, 89, "hexed", 57]],
  ["Focker In-Law", ["focker_in_law", 37, 86, "focker-in-law", 40]],
  [
    "ZERO A.D.: The Birth of Christ",
    ["zero_ad", 43, 70, "zero-ad-the-birth-of-christ", 30],
  ],
  ["The Debut", ["the_debut_2026", 91, 78, "the-debut-2026", 80]],
  ["Behemoth!", ["behemoth_2026", 79, 85, "behemoth-2026", 71]],
  ["Ebenezer", ["ebenezer_2026", 55, 90, "ebenezer", 46]],
]);
const $ = (id) => document.getElementById(id);
const plural = (n, label) => n + " " + label + (n === 1 ? "" : "s");
const release = (name) => name.replace(/ \(2026\)$/, "");
const poster = (movie) =>
  /^https:\/\/images\.fandango\.com\//.test(movie.poster) ? movie.poster : "";
function scores(movie, full = false) {
  const data = reviews.get(release(movie.title));
  if (!data) return "";
  const [slug, critics, audience, page, meta] = data;
  const link = (url, value, label, site, band = "") =>
    `<a class="score" href="${url}" target="_blank" rel="noopener" title="${site} · ${reviewed}"${band && ` data-band="${band}"`}><b>${value}</b><span>${label}</span></a>`;
  const rt = "https://www.rottentomatoes.com/m/" + slug;
  return `<div class="scores">${link(rt, critics + "%", full ? "Tomatometer" : "Rotten Tomatoes", "Rotten Tomatoes")}${
    full ? link(rt, audience + "%", "Popcornmeter", "Rotten Tomatoes") : ""
  }${link(
    `https://www.metacritic.com/movie/${page}/`,
    meta,
    "Metacritic",
    "Metacritic",
    meta > 60 ? "good" : meta >= 40 ? "mixed" : "low",
  )}</div>`;
}
const escaped = (s) => s.replace(/["<>&]/g, "");
const poster600 = (movie) =>
  poster(movie).replace("/ImageRenderer/300/", "/ImageRenderer/600/");

export function createHome({
  icon,
  esc,
  title,
  today,
  modal,
  inspect,
  checkShowing,
  groupLabel,
  located,
  askLocation,
  choose,
  locationName,
  party,
  load,
  loadAround,
  captionAllowed,
}) {
  const root = $("home");
  const plus = (n) =>
    new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
  const sunday = (7 - new Date(today + "T12:00:00").getDay()) % 7;
  const ranges = {
    Today: [today, today],
    Tomorrow: [plus(1), plus(1)],
    Weekend: [plus(Math.max(0, sunday - 1)), plus(sunday)],
    "7 days": [today, plus(6)],
  };
  const saved = stored("home.watchlist", []);
  const watch = new Set(Array.isArray(saved) ? saved : []);
  let range = "Today",
    current,
    data,
    slides,
    slide = 0,
    generation = 0,
    loadedAt = 0,
    controller,
    allMovies = false,
    allVenues = false;
  const name = (movie) => esc(title(movie.title));
  const tags = (labels) =>
    labels
      .slice(0, 4)
      .map(
        (f) => `<span class="badge" data-format="${esc(f)}">${esc(f)}</span>`,
      )
      .join("");
  const meta = (m) =>
    [m.rating, m.runtime, m.genres[0]]
      .filter(Boolean)
      .map(esc)
      .join(" &nbsp;·&nbsp; ");
  // Names the best screens for a movie, including ones past the chosen radius.
  // Those carry their distance, because Find seats won't reach them.
  function bestFormats(m, limit) {
    const near = m.formats,
      wider = data.formatMiles?.[m.title] ?? {};
    return topFormats([...new Set([...near, ...Object.keys(wider)])])
      .slice(0, limit)
      .map((f) => {
        const away =
          located() && !near.includes(f)
            ? ` <small>${Math.round(wider[f])} mi away</small>`
            : "";
        return `<span class="format" data-format="${escaped(f)}">${escaped(f)}${away}</span>`;
      })
      .join("");
  }
  const cover = (m) =>
    `<div class="coverPoster">${`<img src="${esc(poster600(m))}" alt="">`.repeat(2)}</div>`;
  function find(movie, theater) {
    if (!located())
      return askLocation(async () => {
        await refresh();
        if (current?.movies.some((m) => m.title === movie)) find(movie);
        else
          modal(
            "Not playing nearby",
            `<p>${esc(title(movie))} has no showtimes near you for these days. Try more days, or a wider radius from the location button.</p>`,
          );
      });
    $("modal").close();
    const [start, end] = ranges[range];
    choose({ movie, theater, data, start, end });
  }
  const arrow = (dir, what) =>
    `<button data-dir="${dir}" aria-label="${dir === 1 ? "Next" : "Previous"} ${what}">${icon(dir === 1 ? "chevron-right" : "chevron-left", 19)}</button>`;
  // Built once per set of listings. Changing slides fades between the layers.
  function stage() {
    $("spotlight").innerHTML = `
      <div id="heroArt" aria-hidden="true">${slides
        .map(([m, art, , frame]) => {
          if (art) return `<img class="${frame}" src="${art}" alt="">`;
          return poster(m) ? cover(m) : "<i></i>";
        })
        .join("")}</div>
      ${
        slides.length > 1
          ? `<div id="heroNav">${arrow(-1, "movie")}${arrow(1, "movie")}</div>`
          : ""
      }<div id="heroText" aria-live="polite"></div>`;
    if ($("heroNav"))
      $("heroNav").onclick = (e) => {
        const b = e.target.closest("button");
        if (b) turn(+b.dataset.dir);
      };
    spotlight();
  }
  function turn(by) {
    slide = (slide + by + slides.length) % slides.length;
    spotlight();
  }
  function spotlight() {
    const [m, , video, frame] = slides[slide];
    $("spotlight").dataset.frame = frame || "";
    const label = title(m.title);
    const [first, ...rest] = label.split(": ");
    [...$("heroArt").children].forEach((layer, i) =>
      layer.classList.toggle("on", i === slide),
    );
    $("heroText").innerHTML = `
      <h1 class="${label.length > 30 ? "longTitle" : ""}">${esc(first)}${rest.length ? `<i>:</i> <span>${esc(rest.join(": "))}</span>` : ""}</h1>
      ${scores(m, true) || "<i></i>"}
      <div class="featureFacts"><span>${meta(m)}</span>${bestFormats(m, 3) && `<span class="formats">${bestFormats(m, 3)}</span>`}</div>
      <div class="featureButtons">
        <button id="featureFind">Find seats</button>
        ${video ? `<a href="https://www.youtube.com/watch?v=${video}" rel="noopener" target="_blank">Trailer</a>` : ""}
        <button id="watch" aria-pressed="${watch.has(m.title)}" title="Save movie to your home watchlist" aria-label="Save movie to your home watchlist">${icon("bookmark", 19)}</button>
      </div>`;
    $("featureFind").onclick = () => find(m.title);
    $("watch").onclick = () => {
      if (watch.has(m.title)) watch.delete(m.title);
      else watch.add(m.title);
      save("home.watchlist", [...watch]);
      $("watch").setAttribute("aria-pressed", watch.has(m.title));
      shelf();
    };
  }
  function shelf() {
    const movies = current.movies.filter((m) => watch.has(m.title));
    $("watchShelf").hidden = !movies.length;
    $("watchShelf").innerHTML =
      "<b>My watchlist</b>" +
      movies
        .map(
          (m) =>
            `<span><button>${name(m)}${icon("chevron-right", 14)}</button><button aria-label="Remove ${name(m)} from watchlist">${icon("x", 14)}</button></span>`,
        )
        .join("");
    $("watchShelf")
      .querySelectorAll("span")
      .forEach((item, i) => {
        const key = movies[i].title;
        item.firstElementChild.onclick = () => find(key);
        item.lastElementChild.onclick = () => {
          watch.delete(key);
          save("home.watchlist", [...watch]);
          $("watch").setAttribute(
            "aria-pressed",
            watch.has(slides[slide][0].title),
          );
          shelf();
        };
      });
  }
  function posters() {
    const query = $("homeQuery").value.trim().toLowerCase();
    const list = current.movies.filter((m) =>
      m.title.toLowerCase().includes(query),
    );
    const rail = $("posterRail");
    rail.classList.toggle("expanded", allMovies || !!query);
    rail.innerHTML =
      list
        .map(
          (m, i) => `<article>
      <button data-film="${i}" aria-label="Find seats for ${name(m)}">
        <span class="posterFrame">${icon("film", 32)}${poster(m) ? `<img loading="${i < 6 ? "eager" : "lazy"}" src="${esc(poster(m))}" alt="">` : ""}</span>
        <strong>${name(m)}</strong>
      </button>
      ${bestFormats(m, 1)}
      <small>${[m.rating, m.runtime].filter(Boolean).map(esc).join(" · ")}</small>
      ${scores(m)}
    </article>`,
        )
        .join("") || "<p>No matching movies.</p>";
    if (located() && !query) {
      const days = { Today: " today", Tomorrow: " tomorrow", Weekend: " this weekend" }[range];
      rail.insertAdjacentHTML(
        "beforeend",
        `<div id="fewMovies" hidden><b>${plural(list.length, "movie")} near you${days ?? " in the next 7 days"}</b>
        <div>${days ? '<button data-more="days">Show the next 7 days</button>' : ""}<button data-more="area">Change location</button></div></div>`,
      );
    }
    rail.onclick = (e) => {
      const more = e.target.closest("[data-more]")?.dataset.more;
      if (more === "days") return refresh("7 days");
      if (more === "area") return askLocation(() => refresh());
      const b = e.target.closest("[data-film]");
      if (b) find(list[+b.dataset.film].title);
    };
    $("allMovies").textContent = allMovies ? "Show less" : "View all";
    $("railNav").hidden = allMovies || !!query;
    $("allMovies").hidden = !!query;
    rail.scrollLeft = 0;
    fit();
  }
  // When every movie fits in the row there's nothing to search, scroll or
  // expand, so those controls make way for a suggestion in the empty space.
  function fit() {
    const rail = $("posterRail");
    if (!rail) return;
    const spare =
      getComputedStyle(rail).getPropertyValue("--n") - current.movies.length;
    $("homeTools").hidden = spare >= 0 && !$("homeQuery").value;
    const few = $("fewMovies");
    if (!few) return;
    few.hidden = spare < 1;
    few.style.gridColumn = "span " + Math.max(1, spare);
  }
  new ResizeObserver(fit).observe(root);
  function theaters() {
    const list = current.theaters.slice(0, allVenues ? undefined : 3);
    $("venues").innerHTML = list
      .map(
        (t, i) => `<button data-venue="${i}">
      <span class="venueTop">${icon("map-pin")} ${esc(t.area || (t.miles != null ? t.miles + " mi" : "Nearby"))} ${icon("chevron-right")}</span>
      <strong>${esc(t.name)}</strong><small>${plural(t.movies, "movie")} · ${plural(t.count, "showtime")}</small>
      <span class="formatBadges">${tags(t.formats)}</span>
    </button>`,
      )
      .join("");
    $("allVenues").hidden = current.theaters.length <= 3;
    $("allVenues").textContent = allVenues ? "Show less" : "View all";
    $("venues").onclick = (e) => {
      const b = e.target.closest("[data-venue]");
      if (!b) return;
      const t = list[+b.dataset.venue];
      const films = discover(t.shows).movies;
      modal(
        t.name,
        `<p>${esc(t.address)}</p><div id="venueFilms">${films.map((m) => `<button><strong>${name(m)}</strong><small>${plural(m.count, "showtime")}</small>${icon("chevron-right")}</button>`).join("")}</div>`,
      );
      $("venueFilms")
        .querySelectorAll("button")
        .forEach(
          (btn, i) => (btn.onclick = () => find(films[i].title, t.name)),
        );
    };
  }
  // With none in the area, show the closest theater that has IMAX 70mm, for the
  // chosen days or the next week if those have no showtimes left.
  async function nearestFilm() {
    const signal = controller.signal;
    const theater = nearestImax70(data.at);
    const { name, place, zip, site, latitude, longitude } = theater;
    $("filmNote").innerHTML =
      `None in your area for these days. The nearest is <b>${esc(name)}</b> in ${esc(place)}, about ${plural(Math.max(1, Math.round(theater.miles)), "mile")} away.`;
    if (site) {
      $("filmWeek").hidden = true;
      $("filmTimes").innerHTML =
        `<p>Its showtimes are on <a href="${site}" target="_blank" rel="noopener">the theater's website</a>.</p>`;
      return;
    }
    $("filmTimes").innerHTML = "<p>Finding showtimes…</p>";
    try {
      for (const days of new Set([range, "7 days"])) {
        const { shows } = await loadAround(zip, ...ranges[days]);
        if (signal.aborted) return;
        const here = discover(shows.filter(captionAllowed)).imax.filter(
          (s) =>
            Math.abs(s.lat - latitude) < 0.01 && Math.abs(s.lon - longitude) < 0.01,
        );
        if (here.length) return schedule(here);
        $("filmWeek").hidden = true;
      }
      $("filmTimes").innerHTML =
        "<p>No open IMAX 70mm showtimes there in the next 7 days.</p>";
    } catch {
      if (!signal.aborted)
        $("filmTimes").innerHTML =
          "<p>Couldn't load its showtimes. Refresh the page to try again.</p>";
    }
  }
  function schedule(shows = current.imax) {
    let limit = 5,
      cursor = 0;
    $("filmTimes").innerHTML =
      shows
        .map(
          (s, i) => `<div class="filmRow">
      <strong>${new Date(s.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}<br>${esc(s.displayTime)}</strong>
      <div><b>${esc(title(s.movieTitle))}</b><small>${esc(s.name)}</small></div>
      <button data-check="${i}">Check seats</button></div>`,
        )
        .join("") ||
      "<p>No IMAX 70mm screenings listed for this area and date range.</p>";
    const buttons = [...$("filmTimes").querySelectorAll("button")];
    function reveal(count) {
      limit = Math.max(limit, count);
      buttons.forEach((b, i) => (b.parentElement.hidden = i >= limit));
      $("moreFilm").hidden = limit >= buttons.length;
    }
    reveal(limit);
    $("moreFilm").onclick = () => reveal(limit + 10);
    const signal = controller.signal;
    const next = $("nextFilm");
    next.hidden = !shows.length;
    let running = false;
    async function check(button) {
      const index = Number(button.dataset.check);
      button.onclick = () => run([button]);
      button.textContent = "Checking…";
      try {
        const result = await checkShowing(shows[index], signal);
        if (signal.aborted) return;
        if (!result) {
          button.textContent = "No match · Retry";
          return;
        }
        button.textContent = groupLabel(result) + " · View map";
        const expires = Date.now() + 45000;
        button.onclick = () =>
          Date.now() < expires ? inspect(result) : run([button]);
        return result;
      } catch {
        button.textContent = "Map unavailable · Retry";
      }
    }
    // Check only on request. Stop at the first fit or after five maps.
    async function run(batch, advance = false) {
      if (running) return;
      running = true;
      const controls = [...buttons, next, $("moreFilm")];
      controls.forEach((b) => (b.disabled = true));
      const status = $("filmStatus");
      status.textContent = "";
      let count = 0;
      try {
        for (const button of batch) {
          if (signal.aborted) return;
          count++;
          if (advance) cursor++;
          const result = await check(button);
          if (result && !signal.aborted) {
            status.textContent =
              "Found " +
              groupLabel(result) +
              " at " +
              result.name +
              " · " +
              result.displayTime;
            inspect(result);
            return;
          }
        }
        status.textContent =
          "No matching seats confirmed across " +
          plural(count, "showtime") +
          ".";
      } finally {
        controls.forEach((b) => (b.disabled = false));
        running = false;
        labelNext();
      }
    }
    buttons.forEach((b) => {
      b.onclick = () => run([b]);
    });
    function labelNext() {
      const remaining = shows.length - cursor;
      next.textContent = remaining
        ? "Check next " + Math.min(5, remaining)
        : "Check again";
    }
    labelNext();
    next.onclick = () => {
      if (cursor >= shows.length) cursor = 0;
      reveal(cursor + 5);
      run(buttons.slice(cursor, cursor + 5), true);
    };
  }
  function show() {
    const shown = slides?.[slide][0].title;
    const art = (m) => artwork.get(release(m.title));
    slides = featured(current.movies, art).map((m) => [m, ...(art(m) ?? [])]);
    slide = Math.max(
      0,
      slides.findIndex(([m]) => m.title === shown),
    );
    // Theaters and showtimes mean nothing until we know where the visitor is.
    const near = located();
    $("homeDays").hidden = !near;
    $("homeContent").innerHTML = `
      <section id="playing" aria-label="Now playing"><div id="posterRail"></div></section>
      ${
        near
          ? `<section id="filmChart"><div class="homeHeading"><h2>IMAX <em>70mm</em></h2><button class="link" id="filmWeek">Next 7 days</button></div>
        <p id="filmNote">In showtime order · Check for ${plural(party(), "seat")} using your seating preferences.</p>
        <div class="filmChecks"><button id="nextFilm"></button><span id="filmStatus" role="status"></span></div><div id="filmTimes"></div><button class="link" id="moreFilm">More showtimes</button></section>
      <section id="nearbyVenues"><div class="homeHeading"><h2>Top theaters near you</h2><button class="link" id="allVenues">View all</button></div>
        <p>Near ${esc(data.place || locationName())}</p><div id="venues"></div></section>`
          : ""
      }
      <footer>Scores from Rotten Tomatoes and Metacritic · ${reviewed}. Select a score for the latest reviews.</footer>`;
    stage();
    shelf();
    posters();
    $("allMovies").onclick = () => {
      allMovies = !allMovies;
      posters();
    };
    $("homeQuery").oninput = posters;
    $("railNav").onclick = (e) => {
      const b = e.target.closest("button");
      if (b)
        $("posterRail").scrollBy({
          left: Number(b.dataset.dir) * $("posterRail").clientWidth,
          behavior: "smooth",
        });
    };
    if (!near) return;
    schedule();
    theaters();
    $("filmWeek").hidden = range === "7 days";
    $("filmWeek").onclick = () => refresh("7 days", "filmChart");
    if (!current.imax.length && data.at) nearestFilm();
    $("allVenues").onclick = () => {
      allVenues = !allVenues;
      theaters();
    };
  }
  // A quiet refresh keeps the page as it is until the new listings arrive.
  async function refresh(next = range, anchor, quiet = false) {
    controller?.abort();
    controller = new AbortController();
    const run = ++generation;
    range = next;
    if (!quiet) loading();
    try {
      const result = await load(...ranges[range]);
      if (run !== generation) return;
      const found = discover(result.shows.filter(captionAllowed));
      if (!found.movies.length)
        throw Error("No screenings listed. Try a different day or area.");
      data = result;
      current = found;
      loadedAt = Date.now();
      show();
      $("spotlight").inert = false;
      if (anchor) $(anchor)?.scrollIntoView();
    } catch (error) {
      if (run !== generation || quiet) return;
      $("spotlight").hidden = true;
      $("watchShelf").hidden = true;
      $("homeContent").innerHTML =
        `<div class="homeLoading" role="alert">${esc(error.message)} <button id="homeRetry">Retry</button><button id="homeArea">Change location</button></div>`;
      $("homeRetry").onclick = () => refresh();
      $("homeArea").onclick = () => askLocation(() => refresh());
    }
  }
  // Coming back to the tab brings in new listings, unless the visitor is in
  // the middle of something. A new day starts the page over.
  function freshen() {
    if (
      document.hidden ||
      !loadedAt ||
      document.querySelector("dialog[open]") ||
      $("nextFilm")?.disabled ||
      $("homeQuery").value
    )
      return;
    if (new Date().toLocaleDateString("sv-SE") !== today) location.reload();
    else if (Date.now() - loadedAt > 600000) refresh(range, null, true);
  }
  document.addEventListener("visibilitychange", freshen);
  function loading() {
    // Keep the last hero on screen, but not clickable, while new days load.
    $("spotlight").hidden = false;
    $("spotlight").inert = true;
    $("homeTools").hidden = true;
    for (const b of $("homeDays").children)
      b.setAttribute("aria-pressed", b.textContent === range);
    $("homeContent").innerHTML =
      '<div class="homeLoading" role="status">Finding movies…</div>';
  }
  root.innerHTML = `<section id="spotlight" aria-label="Featured movies"></section>
    <div id="watchShelf" hidden></div>
    <div class="homeHeading homeBar"><h2>Now playing</h2>
      <div id="homeDays" role="group" aria-label="Days"${located() ? "" : " hidden"}>${Object.keys(ranges)
        .map((d) => `<button>${d}</button>`)
        .join("")}</div>
      <div id="homeTools" hidden><input id="homeQuery" type="search" placeholder="Search movies" aria-label="Search movies">
        <button class="link" id="allMovies">View all</button><div id="railNav">${arrow(-1, "movies")}${arrow(1, "movies")}</div></div>
    </div><div id="homeContent"></div>`;
  root.addEventListener(
    "error",
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement)) return;
      // If a film's site drops its artwork, show the poster instead.
      const i = [...($("heroArt")?.children ?? [])].indexOf(img);
      if (i < 0 || !poster(slides[i][0])) return (img.hidden = true);
      img.outerHTML = cover(slides[i][0]);
      slides[i][3] = "";
      spotlight();
    },
    true,
  );
  $("homeDays").onclick = (e) => {
    if (e.target.closest("button")) refresh(e.target.textContent);
  };
  $("theaterLink").onclick = (e) => {
    if (root.hidden) return;
    e.preventDefault();
    const go = () => refresh(range, "nearbyVenues");
    if ($("nearbyVenues")) $("nearbyVenues").scrollIntoView();
    else if (located()) go();
    else askLocation(go);
  };
  // Swipe between the featured movies.
  let startX, startY;
  $("spotlight").addEventListener(
    "touchstart",
    (e) => ({ clientX: startX, clientY: startY } = e.touches[0]),
    { passive: true },
  );
  $("spotlight").addEventListener("touchend", (e) => {
    const { clientX, clientY } = e.changedTouches[0];
    const dx = clientX - startX;
    if (slides?.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(clientY - startY))
      turn(dx < 0 ? 1 : -1);
  });
  refresh(range, location.hash === "#theaters" ? "nearbyVenues" : null);
  return {
    refresh: () => refresh(),
    stop() {
      generation++;
      controller.abort();
      document.removeEventListener("visibilitychange", freshen);
      root.replaceChildren();
    },
  };
}
