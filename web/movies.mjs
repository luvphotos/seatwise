// Read by Home and by the nightly job in worker/nightly.ts.
export const release = (name) => name.replace(/ \(2026\)$/, "");
// Wide artwork for the big cards. Movies without any use their poster.
// `frame` names the crop and title style in home.css. Each picture keeps its
// subject clear of the words along the bottom.
export const artwork = new Map([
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
export const reviewed = "2026-12-18";
export const reviews = new Map([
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
