// Research snapshot, 2026-12-17. Source links are kept with each profile.
// Screen dimensions in meters. For each row in labels, centers gives the
// distance (m), horizontal field of view (degrees), and signed tilt (degrees).
// Only numeric geometry is used. Seatwise scores each seat independently.
// observedSeats records alternate live map counts seen for the same numbered
// room and row labels. Never change the supplied seat map to match a model.
export const catalog = [
  {
    venue: "AMC Lincoln Square 13",
    room: 1,
    format: "Dolby Cinema",
    screen: [17.5, 7.6],
    seats: 297,
    labels: "ABCDEFGHJKLMN",
    centers: [
      [7.6, 105, 23], // A
      [8.7, 95, 19], // B
      [9.9, 86, 15], // C
      [11.1, 78, 12], // D
      [12.4, 71, 10], // E
      [13.7, 66, 7], // F
      [15, 61, 6], // G
      [16.4, 56, 4], // H
      [17.8, 52, 3], // J
      [18.4, 51, -5], // K
      [19.7, 48, -7], // L
      [20.9, 46, -8], // M
      [22.4, 43, -9], // N
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/dolby",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 2,
    format: "Standard",
    screen: [9.5, 4],
    seats: 240,
    labels: "ABCDEFGHJKLMNPQR",
    centers: [
      [5.2, 91, 23], // A
      [6, 80, 17], // B
      [6.9, 71, 13], // C
      [7.8, 64, 10], // D
      [8.7, 58, 7], // E
      [9.7, 52, 5], // F
      [10.7, 48, 3], // G
      [11.7, 44, 1], // H
      [12.6, 41, 0], // J
      [13.6, 38, -1], // K
      [14.6, 36, -2], // L
      [15.6, 34, -3], // M
      [16.6, 32, -4], // N
      [17.7, 30, -4], // P
      [18.8, 28, -5], // Q
      [20.2, 26, -6], // R
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-2",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 3,
    format: "Standard",
    screen: [9.5, 4],
    seats: 215,
    labels: "ABCDEFGHJKLMNP",
    centers: [
      [5.1, 90, 20], // A
      [5.9, 80, 15], // B
      [6.8, 71, 11], // C
      [7.7, 64, 8], // D
      [8.7, 58, 5], // E
      [9.6, 53, 3], // F
      [10.6, 48, 2], // G
      [11.6, 45, 0], // H
      [12.5, 41, -1], // J
      [13.5, 39, -2], // K
      [14.5, 36, -3], // L
      [15.5, 34, -4], // M
      [16.5, 32, -5], // N
      [18.1, 29, -5], // P
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-3",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 4,
    format: "Standard",
    screen: [9.5, 4],
    seats: 198,
    labels: "ABCDEFGHJKLM",
    centers: [
      [5, 91, 18], // A
      [5.8, 80, 13], // B
      [6.7, 71, 9], // C
      [7.6, 64, 6], // D
      [8.6, 58, 4], // E
      [9.5, 53, 2], // F
      [10.5, 49, 0], // G
      [11.5, 45, -1], // H
      [12.5, 42, -2], // J
      [13.4, 39, -3], // K
      [14.4, 37, -4], // L
      [15.4, 34, -5], // M
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-4",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 5,
    format: "Standard",
    screen: [9.5, 4],
    seats: 210,
    labels: "ABCDEFGHJKLMNP",
    centers: [
      [5.1, 91, 20], // A
      [5.9, 80, 15], // B
      [6.8, 71, 11], // C
      [7.7, 64, 8], // D
      [8.7, 58, 5], // E
      [9.6, 53, 3], // F
      [10.6, 48, 2], // G
      [11.6, 45, 0], // H
      [12.5, 41, -1], // J
      [13.5, 39, -2], // K
      [14.5, 36, -3], // L
      [15.5, 34, -4], // M
      [16.5, 32, -5], // N
      [18.2, 28, -5], // P
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-5",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 6,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 115,
    labels: "ABCDEFGHJKLM",
    centers: [
      [5, 70, 18], // A
      [5.7, 61, 13], // B
      [6.6, 54, 9], // C
      [7.6, 47, 6], // D
      [8.5, 43, 4], // E
      [9.5, 38, 2], // F
      [10.4, 35, 0], // G
      [11.4, 32, -1], // H
      [12.4, 30, -2], // J
      [13.4, 28, -3], // K
      [14.3, 26, -4], // L
      [15.3, 24, -5], // M
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-6",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 7,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 122,
    labels: "ABCDEFGHJK",
    centers: [
      [4.8, 72, 16], // A
      [5.7, 61, 11], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.4, 43, 2], // E
      [9.3, 39, 0], // F
      [10.3, 36, -1], // G
      [11.3, 33, -2], // H
      [12.2, 30, -3], // J
      [13.2, 28, -4], // K
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-7",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 8,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 122,
    labels: "ABCDEFGHJK",
    centers: [
      [4.8, 72, 16], // A
      [5.7, 61, 11], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.4, 43, 2], // E
      [9.3, 39, 0], // F
      [10.3, 36, -1], // G
      [11.3, 33, -2], // H
      [12.2, 30, -3], // J
      [13.2, 28, -4], // K
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-8",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 9,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 137,
    labels: "ABCDEFGHJKLMN",
    centers: [
      [5, 71, 20], // A
      [5.8, 61, 14], // B
      [6.7, 54, 10], // C
      [7.6, 47, 7], // D
      [8.5, 42, 5], // E
      [9.5, 38, 3], // F
      [10.5, 35, 1], // G
      [11.4, 32, -1], // H
      [12.4, 30, -2], // J
      [13.4, 28, -3], // K
      [14.4, 26, -4], // L
      [15.4, 24, -5], // M
      [16.4, 23, -5], // N
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-9",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 10,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 102,
    labels: "ABCDEFGHJKL",
    centers: [
      [4.8, 72, 17], // A
      [5.7, 62, 12], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.4, 43, 3], // E
      [9.4, 39, 1], // F
      [10.4, 35, -1], // G
      [11.3, 32, -2], // H
      [12.3, 30, -3], // J
      [13.3, 28, -4], // K
      [14.3, 26, -5], // L
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-10",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 11,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 118,
    labels: "ABCDEFGHJKLM",
    centers: [
      [4.9, 71, 18], // A
      [5.8, 61, 13], // B
      [6.6, 54, 9], // C
      [7.6, 47, 6], // D
      [8.5, 43, 4], // E
      [9.4, 39, 2], // F
      [10.4, 35, 0], // G
      [11.4, 32, -1], // H
      [12.4, 30, -2], // J
      [13.4, 28, -3], // K
      [14.3, 26, -4], // L
      [15.3, 24, -5], // M
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-11",
  },
  {
    venue: "AMC Lincoln Square 13",
    room: 12,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 150,
    labels: "ABCDEFGHJKLMN",
    centers: [
      [5.1, 69, 20], // A
      [5.8, 61, 14], // B
      [6.7, 54, 10], // C
      [7.6, 47, 7], // D
      [8.5, 42, 5], // E
      [9.5, 38, 3], // F
      [10.5, 35, 1], // G
      [11.4, 32, -1], // H
      [12.4, 30, -2], // J
      [13.4, 28, -3], // K
      [14.4, 26, -4], // L
      [15.4, 24, -5], // M
      [16.4, 23, -5], // N
    ],
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/auditorium-12",
  },
  // The largest IMAX screen in the United States. Every seat is worked out from
  // the room's geometry instead of a published row table, because the model at
  // `source` leaves out row I and overstates the screen's width up front.
  // - Screen: 101 x 75.6 ft. The full 1.43:1 picture is 21.5 m tall.
  // - Rows: a straight-line fit to that model's 12 rows (within 0.35 m), then
  //   carried on for the 13 rows on the live chart. Rows I to M could be off by
  //   about one row. `front` and `run` are level distances from the screen.
  //   `below` is how far row A's eyes sit under the middle of the screen, and
  //   `rise` how much each row climbs.
  // - Across: the live chart is to scale. Its row spacing puts seats 0.57 m
  //   (22.5 in) apart, a normal seat width.
  {
    venue: "AMC Lincoln Square 13",
    room: 13,
    format: "IMAX",
    screen: [30.8, 23],
    picture: 21.5,
    seats: 520,
    labels: "ABCDEFGHIJKLM",
    // The part of the chart's artwork to show: x, y, width, height.
    crop: [50, 80, 1500, 1060],
    geometry: { front: 14.36, run: 1.088, below: 7.6, rise: 0.5 },
    source: "https://seatvp.com/cinemas/amc-lincoln-square-13/imax",
  },
  {
    venue: "AMC Empire 25",
    room: 1,
    format: "IMAX",
    screen: [17.7, 8.5],
    seats: 302,
    labels: "ABCDEFGHJKLMNPQRST",
    observedSeats: 303,
    centers: [
      [7.6, 113, 31], // A
      [8.2, 104, 26], // B
      [9, 95, 22], // C
      [9.8, 88, 18], // D
      [10.6, 82, 15], // E
      [11.4, 77, 12], // F
      [12.3, 72, 9], // G
      [13.1, 68, 7], // H
      [14, 65, 5], // J
      [15, 61, 3], // K
      [16.1, 58, 2], // L
      [17, 55, 0], // M
      [18, 52, -1], // N
      [19.1, 50, -2], // P
      [20.1, 48, -3], // Q
      [21.5, 44, -4], // R
      [22.6, 43, -5], // S
      [24.1, 40, -6], // T
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/imax",
  },
  {
    venue: "AMC Empire 25",
    room: 2,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 41,
    labels: "ABCDEFG",
    centers: [
      [4.8, 72, 16], // A
      [5.6, 62, 11], // B
      [6.5, 54, 7], // C
      [7.4, 48, 4], // D
      [8.2, 44, 1], // E
      [9.1, 40, -1], // F
      [10, 37, -2], // G
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-2",
  },
  {
    venue: "AMC Empire 25",
    room: 3,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 97,
    labels: "ABCDEFGHJKL",
    observedSeats: 99,
    centers: [
      [4.9, 71, 17], // A
      [5.7, 61, 12], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.5, 43, 3], // E
      [9.4, 39, 1], // F
      [10.4, 35, -1], // G
      [11.3, 32, -2], // H
      [12.3, 30, -3], // J
      [13.3, 28, -4], // K
      [14.3, 26, -5], // L
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-3",
  },
  {
    venue: "AMC Empire 25",
    room: 4,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 59,
    labels: "ABCDEFGH",
    centers: [
      [5, 68, 16], // A
      [5.6, 62, 11], // B
      [6.5, 54, 8], // C
      [7.4, 48, 5], // D
      [8.3, 43, 2], // E
      [9.2, 39, 1], // F
      [10.1, 36, -1], // G
      [11.3, 32, -2], // H
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-4",
  },
  {
    venue: "AMC Empire 25",
    room: 5,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 98,
    labels: "ABCDEFGHJKL",
    centers: [
      [4.9, 71, 17], // A
      [5.7, 61, 12], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.5, 43, 3], // E
      [9.4, 39, 1], // F
      [10.4, 35, -1], // G
      [11.3, 32, -2], // H
      [12.3, 30, -3], // J
      [13.3, 28, -4], // K
      [14.3, 26, -5], // L
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-5",
  },
  {
    venue: "AMC Empire 25",
    room: 6,
    format: "Standard",
    screen: [7, 3.8],
    seats: 116,
    labels: "ABCDEFGHJK",
    centers: [
      [4.9, 75, 17], // A
      [5.7, 65, 12], // B
      [6.6, 57, 8], // C
      [7.5, 50, 5], // D
      [8.4, 45, 3], // E
      [9.4, 41, 1], // F
      [10.3, 38, -1], // G
      [11.3, 35, -2], // H
      [12.2, 32, -3], // J
      [13.2, 30, -4], // K
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-6",
  },
  {
    venue: "AMC Empire 25",
    room: 7,
    format: "Standard",
    screen: [7, 3.8],
    seats: 107,
    labels: "ABCDEFGHJK",
    centers: [
      [4.9, 75, 17], // A
      [5.7, 65, 12], // B
      [6.6, 57, 8], // C
      [7.5, 50, 5], // D
      [8.4, 45, 3], // E
      [9.4, 41, 1], // F
      [10.3, 38, -1], // G
      [11.3, 35, -2], // H
      [12.2, 32, -3], // J
      [13.2, 30, -4], // K
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-7",
  },
  {
    venue: "AMC Empire 25",
    room: 8,
    format: "Dolby Cinema",
    screen: [18.8, 7.8],
    seats: 212,
    labels: "ABCDEFGHJK",
    centers: [
      [7.8, 108, 24], // A
      [8.7, 99, 20], // B
      [9.7, 91, 16], // C
      [10.7, 84, 13], // D
      [11.8, 78, 10], // E
      [14.8, 65, 6], // F
      [16, 61, 4], // G
      [17.1, 57, 3], // H
      [18.3, 54, 2], // J
      [19.8, 50, 0], // K
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/dolby",
  },
  {
    venue: "AMC Empire 25",
    room: 9,
    format: "XL at AMC",
    screen: [15.6, 6.5],
    seats: 245,
    labels: "ABCDEFGHJKLMNPQ",
    centers: [
      [7.9, 93, 19], // A
      [8.8, 86, 16], // B
      [9.6, 80, 13], // C
      [10.5, 74, 10], // D
      [11.5, 69, 8], // E
      [12.4, 65, 7], // F
      [13.3, 61, 5], // G
      [14.3, 57, 4], // H
      [15.3, 54, 2], // J
      [16.3, 51, 1], // K
      [17.2, 49, 0], // L
      [18.2, 46, 0], // M
      [19.3, 44, -1], // N
      [20.4, 42, -2], // P
      [21.9, 38, -3], // Q
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-9",
  },
  {
    venue: "AMC Empire 25",
    room: 10,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 90,
    labels: "ABCDEFGHJKL",
    centers: [
      [4.9, 71, 17], // A
      [5.7, 62, 12], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.5, 43, 3], // E
      [9.4, 39, 1], // F
      [10.4, 35, -1], // G
      [11.3, 32, -2], // H
      [12.3, 30, -3], // J
      [13.3, 28, -4], // K
      [14.3, 26, -5], // L
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-10",
  },
  {
    venue: "AMC Empire 25",
    room: 11,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 74,
    labels: "ABCDEFGHJK",
    centers: [
      [4.9, 70, 16], // A
      [5.7, 62, 11], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.4, 43, 2], // E
      [9.4, 39, 0], // F
      [10.3, 35, -1], // G
      [11.3, 33, -2], // H
      [12.2, 30, -3], // J
      [13.2, 28, -4], // K
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-11",
  },
  {
    venue: "AMC Empire 25",
    room: 12,
    format: "Standard",
    screen: [8, 3.3],
    seats: 205,
    labels: "ABCDEFGHJKLMNPQR",
    centers: [
      [5.1, 82, 24], // A
      [5.9, 71, 18], // B
      [6.8, 62, 14], // C
      [7.7, 56, 10], // D
      [8.8, 49, 7], // E
      [9.6, 45, 5], // F
      [10.6, 41, 3], // G
      [11.6, 38, 1], // H
      [12.6, 35, 0], // J
      [13.6, 33, -1], // K
      [14.5, 31, -2], // L
      [15.6, 29, -3], // M
      [16.7, 27, -4], // N
      [17.6, 26, -4], // P
      [18.6, 24, -5], // Q
      [19.7, 23, -6], // R
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-12",
  },
  {
    venue: "AMC Empire 25",
    room: 13,
    format: "XL at AMC",
    screen: [16.8, 7],
    seats: 307,
    labels: "ABCDEFGHJKLMNPQR",
    centers: [
      [8.5, 94, 19], // A
      [9.3, 87, 16], // B
      [10.2, 81, 13], // C
      [11.2, 75, 11], // D
      [12.1, 70, 9], // E
      [13, 66, 7], // F
      [13.9, 62, 6], // G
      [14.9, 59, 4], // H
      [15.9, 56, 3], // J
      [16.8, 53, 2], // K
      [17.8, 50, 1], // L
      [18.8, 48, 0], // M
      [19.8, 46, 0], // N
      [20.8, 44, -1], // P
      [21.9, 42, -2], // Q
      [23.4, 39, -2], // R
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-13",
  },
  {
    venue: "AMC Empire 25",
    room: 14,
    format: "XL at AMC",
    screen: [15.6, 6.5],
    seats: 250,
    labels: "ABCDEFGHJKLMNPQ",
    centers: [
      [7.9, 93, 19], // A
      [8.8, 86, 16], // B
      [9.6, 80, 13], // C
      [10.5, 74, 10], // D
      [11.5, 69, 8], // E
      [12.4, 65, 7], // F
      [13.4, 61, 5], // G
      [14.3, 57, 4], // H
      [15.3, 54, 2], // J
      [16.3, 51, 1], // K
      [17.3, 49, 0], // L
      [18.2, 46, 0], // M
      [19.3, 44, -1], // N
      [20.5, 41, -2], // P
      [21.9, 38, -3], // Q
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-14",
  },
  {
    venue: "AMC Empire 25",
    room: 15,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 88,
    labels: "ABCDEFGHJKL",
    centers: [
      [4.9, 71, 17], // A
      [5.7, 62, 12], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.5, 43, 3], // E
      [9.4, 39, 1], // F
      [10.4, 35, -1], // G
      [11.3, 32, -2], // H
      [12.3, 30, -3], // J
      [13.3, 28, -4], // K
      [14.3, 26, -5], // L
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-15",
  },
  {
    venue: "AMC Empire 25",
    room: 16,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 69,
    labels: "ABCDEFGHJK",
    centers: [
      [5, 68, 16], // A
      [5.7, 62, 11], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.4, 43, 2], // E
      [9.3, 39, 0], // F
      [10.3, 36, -1], // G
      [11.3, 33, -2], // H
      [12.2, 30, -3], // J
      [13.2, 28, -4], // K
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-16",
  },
  {
    venue: "AMC Empire 25",
    room: 17,
    format: "Standard",
    screen: [8, 3.3],
    seats: 203,
    labels: "ABCDEFGHJKLMNPQR",
    centers: [
      [5.1, 82, 24], // A
      [5.9, 71, 18], // B
      [6.8, 62, 14], // C
      [7.7, 56, 10], // D
      [8.8, 49, 7], // E
      [9.6, 45, 5], // F
      [10.6, 41, 3], // G
      [11.6, 38, 1], // H
      [12.6, 35, 0], // J
      [13.6, 33, -1], // K
      [14.5, 31, -2], // L
      [15.6, 29, -3], // M
      [16.7, 27, -4], // N
      [17.6, 26, -4], // P
      [18.6, 24, -5], // Q
      [19.7, 23, -6], // R
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-17",
  },
  {
    venue: "AMC Empire 25",
    room: 18,
    format: "PRIME",
    screen: [16.4, 6.9],
    seats: 176,
    labels: "ABCDEFGHJK",
    centers: [
      [8.5, 92, 19], // A
      [9.6, 83, 15], // B
      [10.8, 76, 11], // C
      [12.1, 69, 8], // D
      [13.3, 64, 6], // E
      [14.6, 59, 4], // F
      [15.9, 55, 2], // G
      [17.2, 51, 0], // H
      [18.7, 47, -1], // J
      [21.1, 41, -2], // K
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/prime",
  },
  {
    venue: "AMC Empire 25",
    room: 19,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 105,
    labels: "ABCDEFGHJKL",
    centers: [
      [4.9, 70, 17], // A
      [5.7, 61, 12], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.5, 42, 3], // E
      [9.4, 38, 1], // F
      [10.4, 35, -1], // G
      [11.4, 32, -2], // H
      [12.3, 30, -3], // J
      [13.3, 28, -4], // K
      [14.3, 26, -5], // L
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-19",
  },
  {
    venue: "AMC Empire 25",
    room: 20,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 105,
    labels: "ABCDEFGHJKL",
    centers: [
      [4.9, 70, 17], // A
      [5.7, 61, 12], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.5, 42, 3], // E
      [9.4, 38, 1], // F
      [10.4, 35, -1], // G
      [11.4, 32, -2], // H
      [12.3, 30, -3], // J
      [13.3, 28, -4], // K
      [14.3, 26, -5], // L
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-20",
  },
  {
    venue: "AMC Empire 25",
    room: 21,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 89,
    labels: "ABCDEFGHJKL",
    centers: [
      [4.9, 71, 17], // A
      [5.7, 62, 12], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.5, 43, 3], // E
      [9.4, 39, 1], // F
      [10.4, 35, -1], // G
      [11.3, 32, -2], // H
      [12.3, 30, -3], // J
      [13.3, 28, -4], // K
      [14.3, 26, -5], // L
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-21",
  },
  {
    venue: "AMC Empire 25",
    room: 22,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 72,
    labels: "ABCDEFGHJK",
    centers: [
      [4.9, 71, 16], // A
      [5.7, 62, 11], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.4, 43, 2], // E
      [9.3, 39, 0], // F
      [10.3, 36, -1], // G
      [11.3, 33, -2], // H
      [12.2, 30, -3], // J
      [13.2, 28, -4], // K
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-22",
  },
  {
    venue: "AMC Empire 25",
    room: 23,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 57,
    labels: "ABCDEFGHJ",
    centers: [
      [4.9, 69, 16], // A
      [5.7, 62, 11], // B
      [6.5, 54, 8], // C
      [7.4, 48, 5], // D
      [8.4, 43, 2], // E
      [9.3, 39, 0], // F
      [10.2, 36, -1], // G
      [11.2, 33, -2], // H
      [12.1, 30, -3], // J
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-23",
  },
  {
    venue: "AMC Empire 25",
    room: 24,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 74,
    labels: "ABCDEFGHJK",
    centers: [
      [4.9, 70, 16], // A
      [5.7, 62, 11], // B
      [6.6, 54, 8], // C
      [7.5, 48, 5], // D
      [8.4, 43, 2], // E
      [9.4, 39, 0], // F
      [10.3, 35, -1], // G
      [11.3, 33, -2], // H
      [12.2, 30, -3], // J
      [13.2, 28, -4], // K
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-24",
  },
  {
    venue: "AMC Empire 25",
    room: 25,
    format: "Standard",
    screen: [6.6, 3.6],
    seats: 112,
    labels: "ABCDEFGHJKL",
    centers: [
      [4.9, 71, 17], // A
      [5.7, 62, 12], // B
      [6.6, 53, 8], // C
      [7.5, 47, 5], // D
      [8.4, 43, 3], // E
      [9.4, 39, 1], // F
      [10.4, 35, -1], // G
      [11.4, 32, -2], // H
      [12.3, 30, -3], // J
      [13.3, 28, -4], // K
      [14.3, 26, -5], // L
    ],
    source: "https://seatvp.com/cinemas/amc-empire-25/auditorium-25",
  },
  {
    venue: "Regal UA Farmingdale & IMAX",
    room: null,
    format: "IMAX",
    screen: [16, 9],
    seats: 270,
    source:
      "https://premiumcinemaiq.com/venue/ua-farmingdale-stadium-10-and-imax-farmingdale",
  },
  {
    venue: "Regal Westbury IMAX & RPX",
    room: null,
    format: "IMAX",
    screen: [16.2, 9.3],
    seats: 267,
    source:
      "https://premiumcinemaiq.com/venue/ua-westbury-stadium-12-and-imax-westbury",
  },
  {
    venue: "AMC Stony Brook 17",
    room: null,
    format: "IMAX",
    screen: [15.9, 8.5],
    seats: 392,
    source:
      "https://premiumcinemaiq.com/venue/amc-stony-brook-17-and-imax-stony-brook",
  },
];
