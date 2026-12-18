import { discover, isPremiumFormat } from "./discovery.mjs";
import { stored, save } from "./settings.mjs";

// Editorial selections. Only show a feature if the exact release is listed.
// Artwork comes directly from the films' official sites. `frame` names the crop
// in home.css. "lettered" art already shows the movie's title, so the hero
// leaves its own heading to screen readers.
const features = [
  [
    "Avengers: Doomsday",
    "https://lumiere-a.akamaihd.net/v1/images/g_disneymovies_avengers_doomsday_12_917b0588.jpeg",
    "irVNGjRFZGk",
    "figure",
  ],
  [
    "Dune: Part Three",
    "https://www.dunemovie.com/images/bg.jpg",
    "uJqaGLmZpGo",
    "lettered",
  ],
  [
    "The Hunger Games: Sunrise on the Reaping",
    "https://hungergames.movie/assets/img/film/sotr/loading-desktop-sotr-v2.jpg",
    "fS35YSjopjE",
    "emblem",
  ],
];
// Dated review snapshots, never inferred from seat occupancy or age ratings.
const reviews = new Map([
  ["Avengers: Doomsday", ["avengers_doomsday", 41, 84]],
  ["Dune: Part Three", ["dune_part_three", 78, 91]],
  [
    "The Hunger Games: Sunrise on the Reaping",
    ["the_hunger_games_sunrise_on_the_reaping", 66, 94],
  ],
  ["Violent Night 2", ["violent_night_2", 42, 81]],
  ["Disney's Hexed", ["hexed_2026", 69, 89]],
  ["Focker In-Law", ["focker_in_law", 37, 86]],
  ["ZERO A.D.: The Birth of Christ", ["zero_ad", 43, 70]],
  ["The Debut", ["the_debut_2026", 90, 77]],
  ["Behemoth!", ["behemoth_2026", 79, 85]],
  ["Ebenezer", ["ebenezer_2026", 55, 90]],
]);
const $ = (id) => document.getElementById(id);
const plural = (n, label) => n + " " + label + (n === 1 ? "" : "s");
const release = (name) => name.replace(/ \(2026\)$/, "");
const poster = (movie) =>
  /^https:\/\/images\.fandango\.com\//.test(movie.poster) ? movie.poster : "";
function review(movie, full = false) {
  const data = reviews.get(release(movie.title));
  if (!data) return "";
  const [slug, critics, audience] = data;
  return `<a class="reviews" href="https://www.rottentomatoes.com/m/${slug}" target="_blank" rel="noopener" title="Rotten Tomatoes · Dec 18, 2026"><span>${critics}% critics</span>${full ? `<span>${audience}% audience</span>` : ""}</a>`;
}

export function createHome({
  icon,
  esc,
  title,
  today,
  modal,
  inspect,
  checkShowing,
  groupLabel,
  homeLocation,
  choose,
  locationName,
  party,
  load,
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
  const find = (movie, theater) => {
    $("modal").close();
    const [start, end] = ranges[range];
    choose({ movie, theater, data, start, end });
  };
  const arrow = (dir, what) =>
    `<button data-dir="${dir}" aria-label="${dir === 1 ? "Next" : "Previous"} ${what}">${icon(dir === 1 ? "chevron-right" : "chevron-left", 19)}</button>`;
  // The soonest showing in each of a movie's best formats, then the soonest
  // of any kind, up to three.
  function soonest(m) {
    const rank = (f) => (f === "IMAX 70mm" ? 0 : /IMAX|Dolby/.test(f) ? 1 : 2);
    const out = [];
    const add = (show, label) => {
      if (show && out.length < 3 && !out.some((o) => o.show === show))
        out.push({ show, label });
    };
    m.formats
      .filter(isPremiumFormat)
      .sort((a, b) => rank(a) - rank(b))
      .forEach((f) => add(m.shows.find((s) => s.formats?.includes(f)), f));
    m.shows
      .slice(0, 3)
      .forEach((s) => add(s, s.formats?.[0] || "Standard"));
    return out;
  }
  const when = (s) =>
    (s.date === today
      ? ""
      : new Date(s.date + "T12:00:00").toLocaleDateString("en-US", {
          weekday: "short",
        }) + " ") + s.displayTime;
  // Built once per set of listings. Changing slides fades between the layers.
  function stage() {
    $("spotlight").innerHTML = `
      <div id="heroArt" aria-hidden="true">${slides
        .map(([m, art, , frame]) => {
          const src = art || esc(poster(m));
          return src
            ? `<img class="${art ? frame : "coverPoster"}" src="${src}" data-poster="${esc(poster(m))}" alt="">`
            : "<i></i>";
        })
        .join("")}</div>
      <div class="heroInner"><div id="heroText" aria-live="polite"></div>
      ${
        slides.length > 1
          ? `<div id="heroPicks" role="group" aria-label="Featured movies">${slides
              .map(
                ([m], i) =>
                  `<button data-slide="${i}" aria-label="Show ${name(m)}"><span>${poster(m) ? `<img src="${esc(poster(m))}" alt="">` : ""}</span><b>${name(m)}</b></button>`,
              )
              .join("")}</div>`
          : ""
      }</div>`;
    if ($("heroPicks"))
      $("heroPicks").onclick = (e) => {
        const b = e.target.closest("button");
        if (!b || +b.dataset.slide === slide) return;
        slide = +b.dataset.slide;
        spotlight();
      };
    spotlight();
  }
  function spotlight() {
    const [m, , video, frame] = slides[slide];
    $("spotlight").dataset.frame = frame || "";
    const label = title(m.title);
    const parts = label.split(": ");
    [...$("heroArt").children].forEach((layer, i) =>
      layer.classList.toggle("on", i === slide),
    );
    $("heroPicks")
      ?.querySelectorAll("button")
      .forEach((b, i) => b.setAttribute("aria-pressed", i === slide));
    const next = soonest(m);
    $("heroText").innerHTML = `
      <p class="featureKicker">${plural(m.count, "showtime")} at ${plural(m.venues, "theater")} near you</p>
      <h1 class="${label.length > 30 ? "longTitle" : ""}">${esc(parts[0])}${parts.length > 1 ? ":<br>" + esc(parts.slice(1).join(": ")) : ""}</h1>
      <div class="featureFacts"><span>${meta(m)}</span>${review(m, true)}</div>
      <div class="featureButtons">
        <button id="featureFind">${icon("armchair", 20)}Find seats</button>
        ${video ? `<a href="https://www.youtube.com/watch?v=${video}" rel="noopener" target="_blank"><span aria-hidden="true">▶</span> Trailer</a>` : ""}
        <button id="watch" aria-pressed="${watch.has(m.title)}" title="Save movie to your home watchlist" aria-label="Save movie to your home watchlist">${icon("bookmark", 19)}</button>
      </div>
      <div id="heroTimes" role="group" aria-label="Next showings">${next
        .map(
          ({ show, label }, i) =>
            `<button data-time="${i}"><span class="formatBadges">${tags([label])}</span><b>${esc(when(show))}</b><small>${esc(show.name)}</small></button>`,
        )
        .join("")}</div>`;
    $("featureFind").onclick = () => find(m.title);
    $("heroTimes").onclick = (e) => {
      const b = e.target.closest("button");
      if (b) find(m.title, next[+b.dataset.time].show.name);
    };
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
      <div class="posterFacts">${[m.rating, m.runtime].filter(Boolean).map(esc).join(" · ")} ${review(m)}</div>
      <small>${plural(m.count, "showtime")} · ${plural(m.venues, "theater")}</small>
    </article>`,
        )
        .join("") || "<p>No matching movies in this area.</p>";
    rail.onclick = (e) => {
      const b = e.target.closest("[data-film]");
      if (b) find(list[+b.dataset.film].title);
    };
    $("allMovies").textContent = allMovies ? "Show less" : "View all";
    $("railNav").hidden = allMovies || !!query;
    $("allMovies").hidden = !!query;
    rail.scrollLeft = 0;
  }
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
  function schedule() {
    const shows = current.imax;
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
      const remaining = current.imax.length - cursor;
      next.textContent = remaining
        ? "Check next " + Math.min(5, remaining)
        : "Check again";
    }
    labelNext();
    next.onclick = () => {
      if (cursor >= current.imax.length) cursor = 0;
      reveal(cursor + 5);
      run(buttons.slice(cursor, cursor + 5), true);
    };
  }
  function show() {
    const { movies } = current;
    slides = features
      .map(([key, ...rest]) => [
        movies.find((m) => release(m.title) === key),
        ...rest,
      ])
      .filter(([m]) => m);
    if (!slides.length) slides = movies.slice(0, 3).map((m) => [m]);
    slide = 0;
    $("homeContent").innerHTML = `
      <section id="playing" aria-label="Now playing"><div id="posterRail"></div></section>
      <section id="filmChart"><div class="homeHeading"><h2>IMAX <em>70mm</em></h2><button class="link" id="filmWeek">Next 7 days</button></div>
        <p>In showtime order · Check for ${plural(party(), "seat")} using your seating preferences.</p>
        <div class="filmChecks"><button id="nextFilm"></button><span id="filmStatus" role="status"></span></div><div id="filmTimes"></div><button class="link" id="moreFilm">More showtimes</button></section>
      <section id="nearbyVenues"><div class="homeHeading"><h2>Top theaters near you</h2><button class="link" id="allVenues">View all</button></div>
        <p>Near ${esc(data.place || locationName())} · <button class="link" id="homeArea">Change area</button></p><div id="venues"></div></section>
      <footer>Review scores from Rotten Tomatoes · Dec 18, 2026. Select a score for the latest reviews.</footer>`;
    stage();
    shelf();
    posters();
    schedule();
    theaters();
    $("homeArea").onclick = changeArea;
    $("filmWeek").hidden = range === "7 days";
    $("filmWeek").onclick = () => refresh("7 days", "filmChart");
    $("allMovies").onclick = () => {
      allMovies = !allMovies;
      posters();
    };
    $("allVenues").onclick = () => {
      allVenues = !allVenues;
      theaters();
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
  }
  async function refresh(next = range, anchor) {
    controller?.abort();
    controller = new AbortController();
    const run = ++generation;
    range = next;
    // Keep the last hero on screen, but not clickable, while new days load.
    $("spotlight").hidden = false;
    $("spotlight").inert = true;
    $("homeTools").hidden = true;
    for (const b of $("homeDays").children)
      b.setAttribute("aria-pressed", b.textContent === range);
    $("homeContent").innerHTML =
      '<div class="homeLoading" role="status">Finding movies near you…</div>';
    try {
      const result = await load(...ranges[range]);
      if (run !== generation) return;
      data = result;
      current = discover(data.shows.filter(captionAllowed));
      if (!current.movies.length)
        throw Error("No screenings listed. Try a different day or area.");
      show();
      $("spotlight").inert = false;
      $("homeTools").hidden = false;
      if (anchor) $(anchor).scrollIntoView();
    } catch (error) {
      if (run !== generation) return;
      $("spotlight").hidden = true;
      $("watchShelf").hidden = true;
      $("homeContent").innerHTML =
        `<div class="homeLoading" role="alert">${esc(error.message)} <button id="homeRetry">Retry</button><button id="homeArea">Change area</button></div>`;
      $("homeRetry").onclick = () => refresh();
      $("homeArea").onclick = changeArea;
    }
  }
  const changeArea = () => homeLocation(() => refresh());
  root.innerHTML = `<section id="spotlight" aria-label="Featured movies"></section>
    <div id="watchShelf" hidden></div>
    <div class="homeHeading homeBar"><h2>Now playing</h2>
      <div id="homeDays" role="group" aria-label="Days">${Object.keys(ranges)
        .map((d) => `<button>${d}</button>`)
        .join("")}</div>
      <div id="homeTools" hidden><input id="homeQuery" type="search" placeholder="Search movies" aria-label="Search nearby movies">
        <button class="link" id="allMovies">View all</button><div id="railNav">${arrow(-1, "movies")}${arrow(1, "movies")}</div></div>
    </div><div id="homeContent"></div>`;
  root.addEventListener(
    "error",
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement)) return;
      // If a film's site drops its artwork, show the poster instead.
      const spare = img.dataset.poster;
      if (spare && img.getAttribute("src") !== spare) {
        img.className = img.className.replace(/^\w+/, "coverPoster");
        img.src = spare;
        const i = [...img.parentElement.children].indexOf(img);
        slides[i][3] = "";
        if (i === slide) $("spotlight").dataset.frame = "";
      } else img.hidden = true;
    },
    true,
  );
  $("homeDays").onclick = (e) => {
    if (e.target.closest("button")) refresh(e.target.textContent);
  };
  $("theaterLink").onclick = (e) => {
    if (root.hidden) return;
    e.preventDefault();
    if ($("nearbyVenues")) $("nearbyVenues").scrollIntoView();
    else refresh(range, "nearbyVenues");
  };
  refresh(range, location.hash === "#theaters" ? "nearbyVenues" : null);
  return {
    stop() {
      generation++;
      controller.abort();
      root.replaceChildren();
    },
  };
}
