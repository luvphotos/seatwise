// Area lookup for ZIP searches. Keys are provider theater IDs, classified using ny-areas.geojson.
export const districts = new Map([
  ["AAEEV", "Bronx"], // AMC Bay Plaza Cinema 13
  ["AACUB", "Bronx"], // Regal Concourse
  ["AAXUN", "Brooklyn"], // Alamo Drafthouse Downtown Brooklyn
  ["AABTF", "Brooklyn"], // Alpine Cinemas
  ["AAEEY", "Brooklyn"], // Cobble Hill Cinema
  ["AAEEZ", "Brooklyn"], // Kent Theatre
  ["AABKC", "Brooklyn"], // Regal UA Sheepshead Bay
  ["AAWWR", "Brooklyn"], // Williamsburg Cinemas
  ["AAYQO", "Manhattan"], // Alamo Drafthouse Cinema Lower Manhattan
  ["AABQG", "Manhattan"], // AMC 19th St. East 6
  ["AAQCR", "Manhattan"], // AMC 34th Street 14
  ["AABQA", "Manhattan"], // AMC 84th Street 6
  ["AAORE", "Manhattan"], // AMC Empire 25
  ["AANCL", "Manhattan"], // AMC Kips Bay 15
  ["AABQI", "Manhattan"], // AMC Lincoln Square 13
  ["AAOVP", "Manhattan"], // AMC Magic Johnson Harlem 9
  ["AABQC", "Manhattan"], // AMC Orpheum 7
  ["AABQF", "Manhattan"], // AMC Village 7
  ["AAECI", "Manhattan"], // Angelika Film Center & Cafe
  ["AAEFN", "Manhattan"], // Cinema Village
  ["AAYXV", "Manhattan"], // Firehouse: DCTV's Cinema for Documentary Film
  ["AAEFR", "Manhattan"], // New Plaza Cinema
  ["AAEFM", "Manhattan"], // Paris Theater
  ["AAEFP", "Manhattan"], // Quad Cinema
  ["AAPOS", "Manhattan"], // Regal Battery Park
  ["AAYNY", "Manhattan"], // Regal Essex Crossing & RPX
  ["AAODH", "Manhattan"], // Regal Times Square
  ["AAJNK", "Manhattan"], // Regal Union Square ScreenX & 4DX
  ["AAYHN", "Manhattan"], // Roxy Cinema New York
  ["AAECF", "Manhattan"], // Village East By Angelika
  ["AABTN", "Nassau"], // AMC Fantasy 5
  ["AABTO", "Nassau"], // AMC Glen Cove 6
  ["AABQM", "Nassau"], // AMC Levittown 10
  ["AABSX", "Nassau"], // AMC Raceway 10
  ["AABQP", "Nassau"], // AMC Roosevelt Field 8
  ["AANAI", "Nassau"], // Bellmore Movies & The Showplace
  ["AAHQZ", "Nassau"], // Bellmore Playhouse
  ["AABJM", "Nassau"], // Manhasset Cinemas
  ["AABJU", "Nassau"], // Regal Lynbrook
  ["AAODG", "Nassau"], // Regal Westbury IMAX & RPX
  ["AABQJ", "Queens"], // AMC Loews Bay Terrace 6
  ["AABTM", "Queens"], // AMC Loews Fresh Meadows 7
  ["AAEFC", "Queens"], // Cinemart Cinemas
  ["AANSG", "Queens"], // Kew Gardens Cinemas
  ["AAEFI", "Queens"], // Main Street Cinemas
  ["AAEFJ", "Queens"], // North Shore Towers Cinema
  ["AATZO", "Queens"], // Regal Atlas Park
  ["AAYUJ", "Queens"], // Regal Tangram
  ["AAPOT", "Queens"], // Regal UA Kaufman Astoria
  ["AABJW", "Queens"], // Regal UA Midway
  ["AAYMX", "Queens"], // Stuart Cinema & Cafe
  ["AAYQP", "Staten Island"], // Alamo Drafthouse Cinema Staten Island
  ["AAYMZ", "Staten Island"], // AMC Staten Island Mall 11
  ["AAEFL", "Staten Island"], // Atrium Cinema
  ["AAYNJ", "Staten Island"], // Regal Bricktown Charleston
  ["AAYRZ", "Suffolk"], // AMC Huntington Square 12
  ["AALAT", "Suffolk"], // AMC Loews Stony Brook 17
  ["AABTU", "Suffolk"], // AMC Shore 8
  ["AAHQW", "Suffolk"], // Cinema Arts Centre
  ["AAQOF", "Suffolk"], // Island 16: Cinema de Lux
  ["AAUYV", "Suffolk"], // Regal Deer Park
  ["AAKHG", "Suffolk"], // Regal Ronkonkoma
  ["AABKG", "Suffolk"], // Regal UA East Hampton Cinema
  ["AAGVL", "Suffolk"], // Regal UA Farmingdale & IMAX
  ["AACUD", "Suffolk"], // Showcase Cinema de lux Farmingdale
  ["AAHRJ", "Suffolk"], // South Bay Cinemas
  ["AABKH", "Suffolk"], // Southampton Playhouse
  ["AABTP", "Suffolk"], // Sunset Theater
]);

// Only add a visiting note with a source. Today's format and showtime
// information always comes from the listings instead.
export const notes = new Map([
  [
    "AABQP",
    {
      text: "Every auditorium has recliners. For the shortest walk, try the west lot by the cinema or the Red parking deck near JCPenney.",
      source:
        "https://www.simon.com/mall/roosevelt-field/stores/amc-roosevelt-field",
    },
  ],
  [
    "AAODG",
    {
      text: "The IMAX auditorium offers stadium seating, wheelchair access and assisted listening devices.",
      source: "https://www.imax.com/theatre/regal-westbury-imax",
    },
  ],
  [
    "AAXUN",
    {
      text: "All 12 auditoriums have reclining seats with tables. The House of Wax bar is inside the theater.",
      source: "https://drafthouse.com/nyc/theater/downtown-brooklyn",
    },
  ],
  [
    "AABKH",
    {
      text: "Theater 1 is the IMAX room with Dolby Atmos. Theater 3 can project 35mm film. Check the format on your showing.",
      source: "https://www.southamptonplayhouse.com/theater--event-rentals/",
    },
  ],
  [
    "AACUD",
    {
      text: "Look for XPlus for laser projection and Dolby Atmos sound in the large-format auditorium.",
      source:
        "https://www.showcasecinemas.com/theatre-info/x00uf-showcase-cinema-de-lux-farmingdale/",
    },
  ],
  [
    "AAHQW",
    {
      text: "This independent cinema in Huntington has three screens. The largest seats nearly 300 people.",
      source: "https://cinemaartscentre.org/about-us/mission-history",
    },
  ],
]);
