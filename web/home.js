import { discover, isPremiumFormat } from "./discovery.mjs";
import { stored, save } from "./settings.mjs";

// Editorial selections. Only show a feature if the exact release is listed.
// Artwork comes directly from the films' official sites.
const features = [
  [
    "Avengers: Doomsday",
    "https://lumiere-a.akamaihd.net/v1/images/g_disneymovies_avengers_doomsday_12_917b0588.jpeg",
    "irVNGjRFZGk",
  ],
  [
    "Dune: Part Three",
    "https://www.dunemovie.com/images/bg.jpg",
    "uJqaGLmZpGo",
  ],
  [
    "The Hunger Games: Sunrise on the Reaping",
    "https://hungergames.movie/assets/img/film/sotr/trending/whats-trending-official-trailer.jpg",
    "fS35YSjopjE",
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
  function spotlight() {
    const [m, art, video] = slides[slide];
    const label = title(m.title);
    const parts = label.split(": ");
    $("spotlight").innerHTML = `
      ${art ? `<img class="featureArt" src="${art}" fetchpriority="high" alt="">` : poster(m) ? `<img class="featureArt coverPoster" src="${esc(poster(m))}" alt="">` : ""}
      <div class="featureText">
        <div class="featureKicker"><i></i> Featured near you</div>
        <h1 class="${label.length > 30 ? "longTitle" : ""}">${esc(parts[0])}${parts.length > 1 ? ":<br>" + esc(parts.slice(1).join(": ")) : ""}</h1>
        <div class="featureFacts">${meta(m)} ${review(m, true)}</div>
        <div class="formatBadges">${tags(m.formats.filter(isPremiumFormat).sort((a, b) => Number(b === "IMAX 70mm") - Number(a === "IMAX 70mm")))}</div>
        <div class="featureButtons">
          <button class="primary" id="featureFind">${icon("armchair", 19)}Find seats</button>
          ${video ? `<a href="https://www.youtube.com/watch?v=${video}" rel="noopener" target="_blank"><span aria-hidden="true">▶</span> Trailer</a>` : ""}
          <button id="watch" aria-pressed="${watch.has(m.title)}" title="Save movie to your home watchlist" aria-label="Save movie to your home watchlist">${icon("bookmark", 19)}</button>
        </div>
      </div>
      ${slides.length > 1 ? `<div class="slideBar">${arrow(-1, "feature")}<div>${slides.map((s, i) => `<button aria-label="Show ${name(s[0])}" aria-pressed="${i === slide}" data-slide="${i}"></button>`).join("")}</div>${arrow(1, "feature")}</div>` : ""}`;
    $("featureFind").onclick = () => find(m.title);
    $("watch").onclick = () => {
      if (watch.has(m.title)) watch.delete(m.title);
      else watch.add(m.title);
      save("home.watchlist", [...watch]);
      $("watch").setAttribute("aria-pressed", watch.has(m.title));
      shelf();
    };
    $("spotlight").onclick = (e) => {
      const b = e.target.closest("[data-dir],[data-slide]");
      if (!b) return;
      slide = b.dataset.dir
        ? (slide + Number(b.dataset.dir) + slides.length) % slides.length
        : +b.dataset.slide;
      spotlight();
      $("spotlight")
        .querySelector(
          b.dataset.dir
            ? `[data-dir="${b.dataset.dir}"]`
            : `[data-slide="${slide}"]`,
        )
        .focus({ preventScroll: true });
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
      <section id="spotlight" aria-label="Featured movies"></section>
      <div id="watchShelf"></div>
      <section id="playing"><div class="homeHeading"><h2>Now playing</h2>
        <input id="homeQuery" type="search" placeholder="Search movies" aria-label="Search nearby movies">
        <button class="link" id="allMovies">View all</button><div id="railNav">${arrow(-1, "movies")}${arrow(1, "movies")}</div>
      </div><div id="posterRail"></div></section>
      <section id="filmChart"><div class="homeHeading"><h2>IMAX <em>70mm</em></h2><button class="link" id="filmWeek">Next 7 days</button></div>
        <p>In showtime order · Check for ${plural(party(), "seat")} using your seating preferences.</p>
        <div class="filmChecks"><button id="nextFilm"></button><span id="filmStatus" role="status"></span></div><div id="filmTimes"></div><button class="link" id="moreFilm">More showtimes</button></section>
      <section id="nearbyVenues"><div class="homeHeading"><h2>Top theaters near you</h2><button class="link" id="allVenues">View all</button></div>
        <p>Ranked by premium format selection, then movie variety and distance.</p><div id="venues"></div></section>
      <footer>Review scores from Rotten Tomatoes · Dec 18, 2026. Select a score for the latest reviews.</footer>`;
    spotlight();
    shelf();
    posters();
    schedule();
    theaters();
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
    $("homeArea").innerHTML =
      icon("map-pin") + esc(locationName()) + icon("chevron-down", 14);
    for (const b of $("homeDays").children)
      b.setAttribute("aria-pressed", b.textContent === range);
    $("homeContent").innerHTML =
      '<div class="homeLoading" role="status">Finding movies near you…</div>';
    try {
      const result = await load(...ranges[range]);
      if (run !== generation) return;
      data = result;
      current = discover(data.shows.filter(captionAllowed));
      $("homeArea").innerHTML =
        icon("map-pin") +
        esc(data.place || locationName()) +
        icon("chevron-down", 14);
      if (!current.movies.length)
        throw Error("No screenings listed. Try a different day or area.");
      show();
      if (anchor) $(anchor).scrollIntoView();
    } catch (error) {
      if (run !== generation) return;
      $("homeContent").innerHTML =
        `<div class="homeLoading" role="alert">${esc(error.message)} <button id="homeRetry">Retry</button></div>`;
      $("homeRetry").onclick = () => refresh();
    }
  }
  root.innerHTML = `<div class="homeBar"><button id="homeArea"></button><div id="homeDays">${Object.keys(
    ranges,
  )
    .map((d) => `<button>${d}</button>`)
    .join("")}</div></div><div id="homeContent"></div>`;
  root.addEventListener(
    "error",
    (e) => {
      if (e.target instanceof HTMLImageElement) e.target.hidden = true;
    },
    true,
  );
  $("homeArea").onclick = () => homeLocation(() => refresh());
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
